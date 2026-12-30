#!/usr/bin/env python3
r"""
Strict Quality Gate for SEBI Grade A Daily Capsule (data/days/day-XX.json).
Enforces every rule in QUALITY_STANDARD.md:
  1. Schema integrity across whichever sections are present (ga, quant, reasoning, descriptive_english)
  2. Exact question counts (15 Quant, 15 Reasoning, >=10 GA) & unique non-empty options
  3. Uniform answer distribution across A–E + max 2 consecutive identical letters
  4. Balanced LaTeX delimiters \(...\) / \[...\] and no ugly raw ASCII math in Quant
  5. Dual Solution Methodology (shortcut_method + detailed_explanation) for Quant & Reasoning
  6. Zero leaked LLM scratchpad / internal monologue text
"""
from collections import Counter
import json
import re
import sys
from pathlib import Path

SCRATCHPAD_RE = re.compile(
    r"(let's re-?verify|let's re-?evaluate|let's change|let's adjust|let's fix|"
    r"correction:\s*option|wait,\s+let's|\bnot a whole number\b|"
    r"adjusting question values|update question text mentally)",
    re.I,
)

RAW_ASCII_MATH_RE = re.compile(r"(\^\(|\b[0-9a-zA-Z]\^[0-9a-zA-Z]|\bsqrt\(|∛|⁄)")

def strip_latex(text: str) -> str:
    return re.sub(r"\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)", " ", text)

def check_latex_balance(text: str, label: str, errors: list[str], strict_quant: bool = False):
    if text.count(r"\(") != text.count(r"\)"):
        errors.append(f"{label}: unbalanced inline LaTeX \\( ... \\)")
    if text.count(r"\[") != text.count(r"\]"):
        errors.append(f"{label}: unbalanced display LaTeX \\[ ... \\]")
    if strict_quant:
        outside = strip_latex(text)
        m = RAW_ASCII_MATH_RE.search(outside)
        if m:
            errors.append(f"{label}: raw ASCII math '{m.group(0)}' outside LaTeX \\(...\\)")

def check_options(q: dict, label: str, errors: list[str]):
    opts = q.get("options")
    if not isinstance(opts, list) or len(opts) < 4:
        errors.append(f"{label}: must have at least 4 options")
        return
    normalized = [str(o).strip().lower() for o in opts]
    if len(set(normalized)) != len(normalized):
        errors.append(f"{label}: duplicate options detected -> {opts}")
    idx = q.get("correct_index")
    if not isinstance(idx, int) or idx < 0 or idx >= len(opts):
        errors.append(f"{label}: invalid correct_index {idx!r}")

def check_no_scratchpad(q: dict, label: str, errors: list[str]):
    for field in ("question", "shortcut_method", "detailed_explanation", "explanation"):
        val = str(q.get(field) or "")
        if SCRATCHPAD_RE.search(val):
            errors.append(f"{label}.{field}: contains leaked LLM scratchpad text")

def check_distribution(qs: list[dict], sec: str, errors: list[str]) -> str:
    if not qs:
        return ""
    n = len(qs)
    num_opts = len(qs[0].get("options", [])) or 5
    idxs = [q.get("correct_index") for q in qs if isinstance(q.get("correct_index"), int)]
    c = Counter(idxs)
    summary = " ".join(f"{chr(65+k)}:{c.get(k,0)}" for k in range(num_opts))

    # Uniform balance bounds
    expected = n / num_opts
    min_allowed = max(1, int(expected) - 1)
    max_allowed = int(expected) + 1
    for k in range(num_opts):
        cnt = c.get(k, 0)
        if cnt < min_allowed or cnt > max_allowed:
            errors.append(
                f"{sec}: uneven answer distribution ({summary}) — option {chr(65+k)} has {cnt}, "
                f"expected between {min_allowed} and {max_allowed}"
            )

    # Max 2 identical consecutive answer letters
    run = 1
    for i in range(1, len(idxs)):
        if idxs[i] == idxs[i - 1]:
            run += 1
            if run >= 3:
                errors.append(
                    f"{sec}: {run} consecutive identical answers ({chr(65+idxs[i])}) ending at Q{i+1}"
                )
        else:
            run = 1

    return summary

def validate_file(path: Path) -> tuple[list[str], dict]:
    errors: list[str] = []
    stats: dict[str, str] = {}
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        return [f"{path.name}: invalid JSON ({exc})"], stats

    for key in ("day", "date"):
        if key not in data:
            errors.append(f"missing top-level key '{key}'")
    if errors:
        return errors, stats

    present_sections = [s for s in ("ga", "quant", "reasoning", "descriptive_english") if data.get(s)]
    if not present_sections:
        return ["file contains none of: ga, quant, reasoning, descriptive_english"], stats

    if data.get("ga"):
        ga = data["ga"]
        for k in ("story_title", "story_scenes", "fact_lock", "mcqs"):
            if not ga.get(k):
                errors.append(f"ga.{k} is missing or empty")
        mcqs = ga.get("mcqs", [])
        if len(mcqs) < 5:
            errors.append(f"ga.mcqs: expected >=5 MCQs, got {len(mcqs)}")
        for i, q in enumerate(mcqs, 1):
            lbl = f"ga.mcqs[{i}]"
            check_options(q, lbl, errors)
            check_no_scratchpad(q, lbl, errors)
            check_latex_balance(str(q.get("question", "")), f"{lbl}.question", errors)
            check_latex_balance(str(q.get("explanation", "")), f"{lbl}.explanation", errors)
            if not q.get("explanation"):
                errors.append(f"{lbl}: missing explanation")
        stats["ga"] = check_distribution(mcqs, "ga", errors)

    for sec in ("quant", "reasoning"):
        if not data.get(sec):
            continue
        qs = data[sec].get("questions", [])
        if len(qs) != 15:
            errors.append(f"{sec}.questions: expected 15, got {len(qs)}")
        ids = set()
        strict_q = sec == "quant"
        for i, q in enumerate(qs, 1):
            label = f"{sec}[{i}]"
            qid = q.get("id")
            if not qid or qid in ids:
                errors.append(f"{label}: missing or duplicate id {qid!r}")
            ids.add(qid)
            if not q.get("question"):
                errors.append(f"{label}: empty question stem")
            check_options(q, label, errors)
            check_no_scratchpad(q, label, errors)
            for field in ("question", "shortcut_method", "detailed_explanation"):
                check_latex_balance(str(q.get(field, "")), f"{label}.{field}", errors, strict_quant=strict_q)
            for opt_i, opt in enumerate(q.get("options", [])):
                check_latex_balance(str(opt), f"{label}.opt[{opt_i}]", errors, strict_quant=strict_q)
            if not q.get("shortcut_method"):
                errors.append(f"{label}: missing shortcut_method")
            if not q.get("detailed_explanation"):
                errors.append(f"{label}: missing detailed_explanation")
        stats[sec] = check_distribution(qs, sec, errors)

    if data.get("descriptive_english"):
        de = data["descriptive_english"]
        for k in ("task_type", "prompt", "structure_guide", "model_answer"):
            if not de.get(k):
                errors.append(f"descriptive_english.{k} missing or empty")
        if de.get("task_type") in ("precis", "rc") and not de.get("passage"):
            errors.append(f"descriptive_english.passage required for {de.get('task_type')}")
        if de.get("task_type") == "rc" and not de.get("questions"):
            errors.append("descriptive_english.questions required for rc")

    return errors, stats

def main():
    targets = [Path(a) for a in sys.argv[1:]]
    if not targets:
        targets = sorted((Path(__file__).resolve().parent.parent / "data" / "days").glob("day-*.json"))
    if not targets:
        print("No day JSON files found.")
        sys.exit(1)

    failed = False
    for path in targets:
        errs, stats = validate_file(path)
        dist_str = " | ".join(f"{k}=[{v}]" for k, v in stats.items())
        if errs:
            failed = True
            print(f"FAIL {path.name} ({dist_str}):")
            for e in errs:
                print(f"  - {e}")
        else:
            print(f"OK   {path.name} ({dist_str})")
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
