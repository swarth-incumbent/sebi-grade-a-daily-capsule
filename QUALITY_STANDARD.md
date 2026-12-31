# SEBI Grade A Daily Capsule — Non-Negotiable Quality Standard

Every generated day (`data/days/day-XX.json`), whether auto-generated for General Awareness at 05:30 IST or generated manually on request ("Generate next day"), **must** satisfy every rule below before being committed or deployed.

---

## 1. Difficulty Floor (Exam-Level or Harder)
- **No trivial school-level warmups** (never 1-step arithmetic like `5.98 × 14.02` or 1-line inequalities with no traps).
- **General Awareness (10 MCQs/day):** At least **50% hard multi-statement** (`I, II, III`), **`INCORRECT`-statement**, or close threshold-swap traps.
- **Quantitative Aptitude (15 Qs/day):** 2–4 real steps per question, Officer-level distractors, every single numerical answer **independently computed and asserted in Python** before writing JSON.
- **Reasoning Ability (15 Qs/day):** Multi-segment chains, coded/verbal operators, complementary `Either–Or` vs false `Either–Or` traps, `Only a few` / negation traps.
- **Descriptive English (3–2–2 Weekly):** Strictly adheres to exact word-limit windows (`220–280` Essay, `~1/3rd` Précis, `30–55 words/Q` RC) with formal, jargon-free model answers.

## 2. Uniform Answer Distribution (All Subjects)
- Every quiz MUST spread correct answers uniformly across all 5 options (`A`, `B`, `C`, `D`, `E`):
  - **15-question quizzes (Quant & Reasoning):** Target **exact `3, 3, 3, 3, 3`** across A–E (validator hard-enforces `min ≥ 2`, `max ≤ 4` for every option letter).
  - **10-question quizzes (GA):** Target **exact `2, 2, 2, 2, 2`** across A–E (validator hard-enforces `min ≥ 1`, `max ≤ 3` for every option letter).
  - **No long streaks:** Never **3 or more consecutive** questions with the same correct letter (e.g., no `C, C, C`).
  - **Numeric options:** Keep numeric options cleanly sorted ascending while choosing asymmetric distractors so answers naturally fall across A, B, C, D, and E (never always middle option C!).
  - **Reasoning standard options (`Only I / Only II / Either / Neither / Both`):** Design the 15 questions themselves so each of the 5 logical verdicts appears 3 times!

## 3. Textbook-Grade Mathematics (Offline KaTeX)
- All mathematical expressions — fractions (`\frac{a}{b}`), mixed numbers (`2\frac{3}{4}`), powers/exponents (`3^{2x-3}`), subscripts (`x_1`), square & cube roots (`\sqrt{1849}`, `\sqrt[3]{3375}`), algebraic identities, and multi-term equations — MUST use **LaTeX delimiters**:
  - Inline math: `\(...\)`
  - Display math: `\[...\]`
- **Why `\(...\)` instead of `$...$`?** Zero conflict with `$` currency (`$90/barrel`) and coded-inequality symbols (`A $ B`).
- **Forbidden in Quant:** Raw ASCII exponents (`3^(2x-1)`, `12^2`), raw `sqrt(...)`, or ugly stacked Unicode fractions outside KaTeX delimiters.

## 4. Plain Language, Zero Unexplained Jargon & Clean Exam Labels
- **Hinglish GA Stories (Roman script):** Whenever a technical term or short form appears, **spell it out in full and explain it in plain everyday words right there** (e.g., `1 basis point = 0.01%`, `1 trillion = 1 lakh crore`).
- **Fresh Updates Cards:** Tag cleanly as **`Trap`** or **`Frequently Asked`** with crisp 1-line warnings — do NOT repeat exam names (`SEBI`, `Phase I GA`, `Phase II Paper 2`) as filler.
- **Fact-Lock Accuracy:** Every revision MCQ must stay 100% consistent with verified earlier Fact-Lock anchors (no contradictions).

## 5. Dual Solution Methodology & Zero LLM Scratchpad
- Every Quant & Reasoning question MUST include BOTH:
  1. `shortcut_method` — fastest exam trick / mental shortcut (≤ 3 lines)
  2. `detailed_explanation` — complete step-by-step derivation from scratch
- **Zero leaked internal monologue** (`"Wait, let's re-verify"`, `"Let's adjust options"`, etc.) anywhere in JSON.

## 6. Automated Pre-Commit Gate (`scripts/validate_questions.py`)
Every day JSON must pass `python3 scripts/validate_questions.py` with **zero errors** before committing, updating `data/index.json`, bumping `sw.js`, and pushing to `swarth-incumbent/sebi-grade-a-daily-capsule`.

## 7. Standard Quiz Hub Day-Selection Logic
- The **Smart Mix** checkbox is permanently replaced by the **`Only Day X`** checkbox (where `X` is the selected `Cutoff Day X`).
- **When `Only Day X` is checked:** the quiz pool, subject dropdown counts, Missed/Flagged/Bookmarked queues, and session title include **strictly** questions belonging to Day `X` (`q.day === cutoffDay`).
- **When `Only Day X` is unchecked:** the quiz draws a shuffled cumulative mix of questions from **Days 1–X** (`q.day <= cutoffDay`).
- **Post-Submission Summary Filters:** Every submitted quiz summary scorecard exposes clickable **`Correct`**, **`Wrong`**, and **`Skipped`** tiles synced with the review filter pills to isolate any bucket without losing original question numbers.
