#!/usr/bin/env python3
"""
Zero-Cost Daily Content Pipeline for SEBI Grade A Master Prep PWA.
1. Reads syllabus_p1_desc.md + plan_45d_p1_desc.json
2. Pulls real last-24h finance/regulatory items from free official RSS feeds (RBI, SEBI, PIB, Economy)
3. Calls Google Gemini Free Tier API in focused small batches:
   - Batch 1: Hinglish (Roman script) GA Story Capsule + Fact-Lock + 10 cumulative MCQs
   - Batch 2: 15 Quant Qs (new + cumulative Day 1..N-1) with Shortcut + Detailed solutions
   - Batch 3: 15 Reasoning Qs (new + cumulative Day 1..N-1) with Shortcut + Detailed solutions
   - Batch 4: Phase II Paper 1 Descriptive English prompt/passage + Model Answer
4. Validates output via validate_questions.py and saves data/days/day-XX.json

Requires env var: GEMINI_API_KEY (free key from Google AI Studio)
Uses only Python stdlib — zero pip install overhead in GitHub Actions!
"""
import argparse
import datetime as dt
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLAN_PATH = ROOT / "plan_45d_p1_desc.json"
SYLLABUS_PATH = ROOT / "syllabus_p1_desc.md"
DAYS_DIR = ROOT / "data" / "days"

RSS_FEEDS = [
    ("RBI Press", "https://rbi.org.in/pressreleases_rss.xml"),
    ("RBI Notifications", "https://rbi.org.in/notifications_rss.xml"),
    ("SEBI News", "https://www.sebi.gov.in/sebirss.xml"),
    ("PIB Finance", "https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3"),
    ("ET Markets", "https://economictimes.indiatimes.com/markets/rssfeeds/1977021501.cms"),
]

DEFAULT_MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
MODEL_FALLBACKS = [
    DEFAULT_MODEL,
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.6-flash",
    "gemini-4-hydrogen",
]

def fetch_rss_items(max_per_feed: int = 5) -> list[dict]:
    items = []
    headers = {"User-Agent": "Mozilla/5.0 (SEBI-Grade-A-Study-Bot/1.0)"}
    for source, url in RSS_FEEDS:
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=12) as resp:
                xml_bytes = resp.read()
            root = ET.fromstring(xml_bytes)
            for item in root.findall(".//item")[:max_per_feed]:
                title = (item.findtext("title") or "").strip()
                pub = (item.findtext("pubDate") or "").strip()
                desc = re.sub(r"<[^>]+>", "", (item.findtext("description") or "")).strip()[:220]
                if title:
                    items.append({"source": source, "date": pub[:16], "title": title, "summary": desc})
        except Exception as exc:
            print(f"[warn] RSS {source} skipped: {exc}", file=sys.stderr)
    return items[:18]

def call_gemini_json(prompt: str, api_key: str, retries: int = 2) -> dict:
    # Deduplicate while preserving order
    candidates = list(dict.fromkeys(MODEL_FALLBACKS))
    payload = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json"},
    }).encode("utf-8")

    last_err = None
    for model in candidates:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        for attempt in range(1, retries + 1):
            try:
                req = urllib.request.Request(
                    url,
                    data=payload,
                    headers={
                        "Content-Type": "application/json",
                        "x-goog-api-key": api_key,
                    },
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=120) as resp:
                    body = json.loads(resp.read().decode("utf-8"))
                text = body["candidates"][0]["content"]["parts"][0]["text"]
                text = re.sub(r"^```json\s*|\s*```$", "", text.strip(), flags=re.I)
                print(f"[ok] Generated via {model}")
                return json.loads(text)
            except urllib.error.HTTPError as exc:
                err_body = ""
                try:
                    err_body = exc.read().decode("utf-8", errors="ignore")[:220]
                except Exception:
                    pass
                print(f"[warn] {model} attempt {attempt}/{retries} failed: HTTP {exc.code} {err_body}", file=sys.stderr)
                last_err = exc
                if exc.code == 404:
                    break  # Skip straight to next fallback model
                time.sleep(3 * attempt)
            except Exception as exc:
                print(f"[warn] {model} attempt {attempt}/{retries} failed: {exc}", file=sys.stderr)
                last_err = exc
                time.sleep(3 * attempt)
    raise RuntimeError(f"All Gemini fallback models failed: {last_err}")

def prior_topics_summary(plan: dict, day_num: int, section: str) -> str:
    if day_num <= 1:
        return "None (Day 1 — 100% new questions)."
    lines = []
    for d in plan["days"][: day_num - 1]:
        m = d["modules"][section]
        label = m.get("topic") or m.get("backlog_topic")
        lines.append(f"Day {d['day']} ({m['syllabus_ref']}): {label}")
    return "\n".join(lines[-20:])

def prior_fact_locks_summary(day_num: int) -> str:
    """Collects verified fact_lock anchors from earlier days so revision MCQs never contradict them."""
    if day_num <= 1:
        return "None."
    anchors = []
    for d in range(max(1, day_num - 6), day_num):
        p = DAYS_DIR / f"day-{d:02d}.json"
        if not p.exists():
            continue
        try:
            c = json.loads(p.read_text(encoding="utf-8"))
            for f in (c.get("ga", {}).get("fact_lock") or [])[:6]:
                anchors.append(f"- [Day {d}] {f.get('text', '')}")
        except Exception:
            continue
    return "\n".join(anchors) if anchors else "None."

FIXED_ORDER_PAT = re.compile(
    r"(only\s*(i|1|conclusion\s*i)|all\s+of\s+the\s+above|none\s+of\s+the\s+above|both\s+i\s+and\s+ii|neither\s+i\s+nor\s+ii)",
    re.I,
)

def balance_option_distribution(questions: list[dict], seed: int = 1) -> list[dict]:
    """
    Guarantees uniform answer spread across A–E (e.g. 2 each for 10Q, 3 each for 15Q)
    with no more than 2 identical answer letters in a row, while keeping fixed-order
    templates (e.g. 'Only I / Only II / Either / Neither / Both') untouched.
    """
    import random
    if not questions:
        return questions
    num_opts = len(questions[0].get("options", [])) or 5
    n = len(questions)
    rng = random.Random(seed * 997 + n)

    # Build a target slot sequence with uniform counts and no 3-in-a-row
    base_slots = [k for k in range(num_opts) for _ in range(n // num_opts)]
    extra = list(range(num_opts))
    rng.shuffle(extra)
    base_slots.extend(extra[: n - len(base_slots)])

    for _ in range(200):
        rng.shuffle(base_slots)
        if not any(
            i >= 2 and base_slots[i] == base_slots[i - 1] == base_slots[i - 2]
            for i in range(len(base_slots))
        ):
            break

    for q, target_idx in zip(questions, base_slots):
        opts = q.get("options")
        cidx = q.get("correct_index")
        if not isinstance(opts, list) or len(opts) != num_opts or not isinstance(cidx, int):
            continue
        if any(FIXED_ORDER_PAT.search(str(o)) for o in opts):
            continue
        correct_val = opts[cidx]
        distractors = [o for j, o in enumerate(opts) if j != cidx]
        rng.shuffle(distractors)
        new_opts = distractors[:target_idx] + [correct_val] + distractors[target_idx:]
        q["options"] = new_opts
        q["correct_index"] = target_idx
    return questions

def rebuild_index():
    avail = []
    ga_days = []
    practice_days = []
    for p in sorted(DAYS_DIR.glob("day-*.json")):
        stem = p.stem.split("-")[1]
        if not stem.isdigit():
            continue
        dnum = int(stem)
        try:
            content = json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            continue
        avail.append(dnum)
        if content.get("ga"):
            ga_days.append(dnum)
        if content.get("quant") and content.get("reasoning") and content.get("descriptive_english"):
            practice_days.append(dnum)

    index_path = ROOT / "data" / "index.json"
    ist_today = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).date().isoformat()
    index_path.write_text(
        json.dumps(
            {
                "available_days": sorted(avail),
                "ga_days": sorted(ga_days),
                "practice_days": sorted(practice_days),
                "last_updated": ist_today,
            },
            indent=2,
        )
        + "\n",
        encoding="utf-8",
    )
    print(f"Updated {index_path} -> avail={len(avail)}, ga={len(ga_days)}, practice={len(practice_days)}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--day", type=int, help="Day number (1..45). Defaults to today's IST scheduled day.")
    parser.add_argument("--mode", choices=["ga-only", "all"], default="ga-only", help="ga-only updates ONLY General Awareness (default for daily cron).")
    parser.add_argument("--force", action="store_true", help="Overwrite existing section(s) for that day.")
    args = parser.parse_args()

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        print("Error: GEMINI_API_KEY environment variable is not set.", file=sys.stderr)
        sys.exit(1)

    plan = json.loads(PLAN_PATH.read_text(encoding="utf-8"))
    if args.day:
        day_num = args.day
    else:
        ist_today_iso = dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).date().isoformat()
        match = next((d["day"] for d in plan["days"] if d["date"] == ist_today_iso), None)
        if match:
            day_num = match
        else:
            existing_ga = set()
            for p in DAYS_DIR.glob("day-*.json"):
                try:
                    c = json.loads(p.read_text(encoding="utf-8"))
                    if c.get("ga"):
                        existing_ga.add(int(p.stem.split("-")[1]))
                except Exception:
                    pass
            day_num = next((d["day"] for d in plan["days"] if d["day"] not in existing_ga), 45)

    out_path = DAYS_DIR / f"day-{day_num:02d}.json"
    existing_data = {}
    if out_path.exists():
        try:
            existing_data = json.loads(out_path.read_text(encoding="utf-8"))
        except Exception:
            existing_data = {}

    if args.mode == "ga-only" and existing_data.get("ga") and not args.force:
        print(f"{out_path.name} already has GA content (use --force to regenerate).")
        return
    if args.mode == "all" and out_path.exists() and all(existing_data.get(k) for k in ("ga", "quant", "reasoning", "descriptive_english")) and not args.force:
        print(f"{out_path.name} already has all 4 sections (use --force to regenerate).")
        return

    day_meta = next(d for d in plan["days"] if d["day"] == day_num)
    rss_items = fetch_rss_items()
    rss_blob = json.dumps(rss_items, ensure_ascii=False, indent=2) if rss_items else "No live RSS items reachable today — focus deeply on verified backlog topic."

    print(f"Generating Day {day_num} ({day_meta['date']}) [mode={args.mode}] with {len(rss_items)} RSS items...")

    # Batch 1: GA Hinglish Story Capsule + Fact-Lock + 10 MCQs
    ga_m = day_meta["modules"]["ga"]
    ga_prompt = f"""You are a veteran Indian banking & financial-market exam faculty creating Day {day_num} General Awareness Capsule.
Target Backlog Topic: {ga_m['backlog_topic']} ({ga_m['syllabus_ref']})
Context Note: {ga_m['backlog_note']}
Fresh Last-24h Official RSS Items (pick only economy, banking, market, policy & governance-relevant ones):
{rss_blob}
Previous Days Covered (include {ga_m['cumulative_revision_mcqs']} cumulative revision MCQs from these):
{prior_topics_summary(plan, day_num, 'ga')}
Verified Earlier Fact-Lock Anchors (MUST NEVER contradict these in revision MCQs!):
{prior_fact_locks_summary(day_num)}

STRICT LANGUAGE & CLARITY RULES (CRITICAL):
- Write the story in NATURAL, SIMPLE, VIVID **Hinglish in Roman script** (mix of everyday Hindi + easy English) so a beginner remembers every fact effortlessly.
- **NO unexplained jargon, keywords, technical terminologies, or short forms anywhere** (story, fresh_wire, fact_lock, or explanations). Whenever a short form or technical term MUST appear (e.g., for exam recognition), ALWAYS spell out its full meaning in plain everyday words right next to it (e.g., instead of "SDF 5.75% aur MSF 6.25%", write "ek rate jis par banks apna extra paisa Reserve Bank ke paas bina girvi rakhe jama karte hain (Standing Deposit Facility — 5.75%), aur ek rate jis par emergency mein banks mehenga loan lete hain (Marginal Standing Facility — 6.25%)").
- Wrap key exam numbers/dates/names inside ==double equals== so the UI highlights them.
- In `fresh_wire`, do NOT keep repeating "SEBI", "Phase I GA", "Phase II Paper 2", or official press-release codes as filler. Simply give a short crisp `note` starting with either **"Trap:"** or **"Frequently Asked:"** telling the student what subtle detail examiners twist.
- Never invent fake circular numbers, fake dates, or unverified policy claims. Stick strictly to the RSS summaries and verified backlog context.

STRICT DIFFICULTY & ANSWER-BALANCE RULES (EXAM-LEVEL OR HARDER):
- Public officer exams test deep multi-statement traps, NOT trivial one-liners.
- At least 5 of the 10 MCQs MUST be **multi-statement** ("Consider the following statements: I..., II..., III... Which of the above is/are correct?"), **INCORRECT-statement**, or **close numerical/threshold swap traps**.
- Spread `correct_index` uniformly across 0, 1, 2, 3, 4 (exact 2 each of A, B, C, D, E; never 3 identical answers in a row).
- Every MCQ explanation must be plain English with zero unexplained abbreviations.

Return ONLY valid JSON:
{{
  "story_title": "<catchy plain-language headline>",
  "story_subtitle": "<1-line plain summary — no acronym soup>",
  "story_scenes": [
    {{"label": "Scene 1 · ...", "paragraphs": ["...", "..."]}},
    {{"label": "Scene 2 · ...", "paragraphs": ["...", "..."]}},
    {{"label": "Scene 3 · ...", "paragraphs": ["...", "..."]}}
  ],
  "fresh_wire": [
    {{"date": "...", "source": "...", "title": "<plain title>", "tag": "Trap|Frequently Asked", "note": "<crisp 1-line warning without repeating exam names>"}}
  ],
  "fact_lock": [
    {{"tag": "TRAP|FREQUENT|RATES|MARKETS|ECONOMY|RULES|STATIC", "text": "<plain-English exact fact; spell out any short form in brackets>"}}
  ],
  "mcqs": [
    {{
      "id": "ga{day_num}_1",
      "syllabus_ref": "GA-U1",
      "origin": "new|revision",
      "source_day": <int>,
      "difficulty": "moderate|hard",
      "question": "...",
      "options": ["...", "...", "...", "...", "..."],
      "correct_index": <0-4>,
      "explanation": "<plain English explanation, no unexplained short forms>"
    }}
  ]
}}
Generate EXACTLY 10 MCQs ({ga_m['new_mcqs']} origin='new', {ga_m['cumulative_revision_mcqs']} origin='revision')."""
    ga_data = call_gemini_json(ga_prompt, api_key)
    if ga_data.get("mcqs"):
        ga_data["mcqs"] = balance_option_distribution(ga_data["mcqs"], seed=day_num * 10 + 1)

    # Batch 2 & 3: Quant & Reasoning (15 Qs each, exam-level or harder, dual solutions, solve-first)
    def gen_quiz_batch(section: str) -> dict:
        m = day_meta["modules"][section]
        prompt = f"""You are a tough senior Indian officer-level exam question setter (Bank PO Mains / Regulatory Officer Grade A standard).
Section: {section.upper()} | Day {day_num}
Today's Topic: {m['topic']} ({m['syllabus_ref']})
Subtopics: {', '.join(m['subtopics'])} | Target Floor: EXAM-LEVEL OR HARDER (no easy school-level warmups!)
Split: EXACTLY {m['new_questions']} origin='new' questions from today's topic + {m['cumulative_revision_questions']} origin='revision' questions from previous days:
{prior_topics_summary(plan, day_num, section)}

DIFFICULTY, MATH FORMATTING & BALANCE RULES (CRITICAL):
- NEVER write trivial one-step school arithmetic (NO "5.98 x 14.02", NO "8 + 8 x 8 / 8 - 8", NO "184 + 316 - 225", NO simple single-line direct inequalities with zero traps).
- QUANT TEXTBOOK MATH (MANDATORY): Format EVERY mathematical expression, fraction, root, power, subscript, and equation with KaTeX LaTeX delimiters \\(...\\) (inline) or \\[...\\] (display) — e.g. \\(\\frac{{4}}{{7}} \\times \\frac{{9}}{{11}} \\times 1155 - \\sqrt[3]{{3375}}\\); NEVER use raw ASCII like `3^(2x-1)` or `sqrt(x)`!
- UNIFORM ANSWER DISTRIBUTION: Spread `correct_index` uniformly across 0, 1, 2, 3, 4 (exact 3 each of A, B, C, D, E; never 3 identical answers in a row!).
- QUANT: Every question must take 2–4 real steps (mixed fractions, nested roots/surds, decimal approximations with close options, percentage-to-fraction combos, multi-condition word problems, exponent/equation traps, or two-variable comparisons). Mix ~60% moderate-hard + ~40% hard.
- REASONING: Include multi-statement bridges (3–4 segments), coded symbols (including "neither greater nor smaller", "not equal to"), complementary either-or traps, "Only a few" / negation traps, and close distractors.
- Avoid unexplained jargon or short forms in explanations — write plain, crisp English steps.

ACCURACY GUARANTEE (CRITICAL):
- Solve every single question step-by-step internally BEFORE locking options.
- All 5 options MUST be distinct, close/plausible distractors, and mathematically/logically unambiguous.
- Double-check that options[correct_index] EXACTLY matches your detailed_explanation final result.
- NEVER include internal thinking, self-corrections, "Wait", "Let's re-verify", or "Let's adjust" inside any JSON field. Emit ONLY polished final student-facing text.
- Include BOTH methodologies for every single question (no pre-reading lesson needed):
  1. "shortcut_method": fastest exam trick / elimination / mental math / diagram rule (<= 3 lines).
  2. "detailed_explanation": complete step-by-step conceptual derivation from scratch.

Return ONLY valid JSON:
{{
  "questions": [
    {{
      "id": "{section[0]}{day_num}_1",
      "syllabus_ref": "{m['syllabus_ref']}",
      "origin": "new|revision",
      "source_day": <int>,
      "difficulty": "moderate|hard",
      "question": "...",
      "options": ["...", "...", "...", "...", "..."],
      "correct_index": <0-4>,
      "shortcut_method": "...",
      "detailed_explanation": "..."
    }}
  ]
}}
Generate EXACTLY 15 questions."""
        return call_gemini_json(prompt, api_key)

    full_day = dict(existing_data)
    full_day["day"] = day_num
    full_day["date"] = day_meta["date"]
    full_day["weekday"] = day_meta["weekday"]
    full_day["ga"] = ga_data
    full_day["ga_generated_at"] = dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")

    if args.mode == "all":
        quant_data = gen_quiz_batch("quant")
        reasoning_data = gen_quiz_batch("reasoning")
        if quant_data.get("questions"):
            quant_data["questions"] = balance_option_distribution(quant_data["questions"], seed=day_num * 10 + 2)
        if reasoning_data.get("questions"):
            reasoning_data["questions"] = balance_option_distribution(reasoning_data["questions"], seed=day_num * 10 + 3)

        # Batch 4: Descriptive English
        de_m = day_meta["modules"]["descriptive_english"]
        de_prompt = f"""You are a strict 20-year senior Descriptive English teacher for Indian regulatory officer exams.
Day {day_num} ({day_meta['weekday']}) Task: {de_m['task_type'].upper()} ({de_m['marks']} marks)
Topic / Title: {de_m['title']}
Coaching Focus: {de_m['coaching_focus']}
Word Limit: {de_m['word_limit']['min']}–{de_m['word_limit']['max']} words (target {de_m['word_limit']['target']})

Use clear, simple, formal English without unnecessary jargon or unexplained short forms (always spell out any term on first mention).

Return ONLY valid JSON:
{{
  "task_type": "{de_m['task_type']}",
  "prompt": "{de_m['title']}",
  "structure_guide": "<concise 2-3 sentence Day-{day_num} plain-English coaching blueprint explaining exact structure/rules before typing>",
  "passage": "<original 320-380 word finance/economy editorial passage if task_type is precis or rc, else empty string>",
  "questions": ["<5 sharp inference/paraphrase RC questions if task_type is rc, else empty array>"],
  "model_answer": "<high-scoring crisp model answer strictly within the word limit>",
  "model_notes": ["<3 brief plain-English notes highlighting what earns high marks>"]
}}"""
        de_data = call_gemini_json(de_prompt, api_key)
        full_day["quant"] = quant_data
        full_day["reasoning"] = reasoning_data
        full_day["descriptive_english"] = de_data
        full_day["generated_at"] = dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")
    else:
        print(f"[ga-only] Preserved existing sections: {[k for k in ('quant', 'reasoning', 'descriptive_english') if full_day.get(k)]}")

    DAYS_DIR.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(full_day, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Wrote {out_path}")

    rebuild_index()

    # Run validation guard
    import subprocess
    res = subprocess.run([sys.executable, str(ROOT / "scripts" / "validate_questions.py"), str(out_path)])
    if res.returncode != 0:
        print("Validation flagged issues — please review output above.", file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
