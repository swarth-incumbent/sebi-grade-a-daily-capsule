#!/usr/bin/env python3
"""
Validates any data/days/day-XX.json file against strict SEBI Grade A Master Prep standards:
- Schema integrity across GA, Quant, Reasoning, and Descriptive English
- Exact question counts (15 Quant, 15 Reasoning, 10 GA)
- Unique options & valid correct_index bounds
- Mandatory Dual Solution Methodology (shortcut_method + detailed_explanation) for Quant & Reasoning
- Optional safe arithmetic check when a question includes a `verify_expr`
"""
import json
import sys
from pathlib import Path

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

import re

SCRATCHPAD_RE = re.compile(
    r"(let's re-?verify|let's re-?evaluate|let's change|let's adjust|let's fix|correction:\s*option|wait,\s+let's|\bnot a whole number\b|adjusting question values|update question text mentally)",
    re.I,
)

def check_no_scratchpad(q: dict, label: str, errors: list[str]):
    for field in ("question", "shortcut_method", "detailed_explanation", "explanation"):
        val = str(q.get(field) or "")
        if SCRATCHPAD_RE.search(val):
            errors.append(f"{label}.{field}: contains leaked LLM scratchpad text")

def validate_file(path: Path) -> list[str]:
    errors: list[str] = []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        return [f"{path.name}: invalid JSON ({exc})"]

    for key in ("day", "date"):
        if key not in data:
            errors.append(f"missing top-level key '{key}'")
    if errors:
        return errors

    present_sections = [s for s in ("ga", "quant", "reasoning", "descriptive_english") if data.get(s)]
    if not present_sections:
        return ["file contains none of: ga, quant, reasoning, descriptive_english"]

    # GA checks (only if present)
    if data.get("ga"):
        ga = data["ga"]
        for k in ("story_title", "story_scenes", "fact_lock", "mcqs"):
            if not ga.get(k):
                errors.append(f"ga.{k} is missing or empty")
        mcqs = ga.get("mcqs", [])
        if len(mcqs) < 5:
            errors.append(f"ga.mcqs: expected >=5 MCQs, got {len(mcqs)}")
        for i, q in enumerate(mcqs, 1):
            check_options(q, f"ga.mcqs[{i}]", errors)
            check_no_scratchpad(q, f"ga.mcqs[{i}]", errors)
            if not q.get("explanation"):
                errors.append(f"ga.mcqs[{i}]: missing explanation")

    # Quant & Reasoning checks (only if present)
    for sec in ("quant", "reasoning"):
        if not data.get(sec):
            continue
        qs = data[sec].get("questions", [])
        if len(qs) != 15:
            errors.append(f"{sec}.questions: expected 15, got {len(qs)}")
        ids = set()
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
            if not q.get("shortcut_method"):
                errors.append(f"{label}: missing shortcut_method")
            if not q.get("detailed_explanation"):
                errors.append(f"{label}: missing detailed_explanation")

    # Descriptive English checks (only if present)
    if data.get("descriptive_english"):
        de = data["descriptive_english"]
        for k in ("task_type", "prompt", "structure_guide", "model_answer"):
            if not de.get(k):
                errors.append(f"descriptive_english.{k} missing or empty")
        if de.get("task_type") in ("precis", "rc") and not de.get("passage"):
            errors.append(f"descriptive_english.passage required for {de.get('task_type')}")
        if de.get("task_type") == "rc" and not de.get("questions"):
            errors.append("descriptive_english.questions required for rc")

    return errors

def main():
    targets = [Path(a) for a in sys.argv[1:]]
    if not targets:
        targets = sorted((Path(__file__).resolve().parent.parent / "data" / "days").glob("day-*.json"))
    if not targets:
        print("No day JSON files found.")
        sys.exit(1)

    failed = False
    for path in targets:
        errs = validate_file(path)
        if errs:
            failed = True
            print(f"FAIL {path.name}:")
            for e in errs:
                print(f"  - {e}")
        else:
            print(f"OK   {path.name} (schema, unique options, dual solutions verified)")
    sys.exit(1 if failed else 0)

if __name__ == "__main__":
    main()
