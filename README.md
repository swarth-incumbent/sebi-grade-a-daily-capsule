# SEBI Grade A Master Prep PWA (₹0 Free Architecture)

Your unified **Phase I Paper 1 + Phase II Paper 1** daily prep companion — built to mirror your Paper 2 PWA's reference-driven blueprint (`syllabus_p1_desc.md` + `plan_45d_p1_desc.json`).

## What's Inside
- **General Awareness (`GA Story`):** Daily Roman-script **Hinglish Story Capsule** blending **fresh last-24h regulatory/economy RSS news** + **Aug–Dec 2026 backlog** + **Fact-Lock Box** (bookmarkable!) + **10 cumulative MCQs**.
- **Quantitative Aptitude (`Quant`):** **No pre-reading lessons.** 15 cumulative questions/day (`New Today` + `Day 1 → N-1 Revision`) with **Shortcut Method** + **Detailed Explanation** on every question.
- **Reasoning Ability (`Reasoning`):** **No pre-reading lessons.** 15 cumulative questions/day with **Shortcut Method** + **Detailed Explanation** on every question.
- **Descriptive English (`Descriptive`):** **3–2–2 Weekly Split** (`Mon/Wed/Fri` **Essay 30m** · `Tue/Thu` **Précis 30m** · `Sat/Sun` **RC 40m**). Plain-text computer editor, live word counter, countdown timer, **strict 20-year SEBI mentor red-pen grading** (`"Don't write X → Write Y (Why)"`), and side-by-side Best-Fit Model Answer.
- **Official Exam Timing & Scoring:** SEBI Phase I `+1 / −0.25` negative marking built directly into the quiz engine.
- **Offline PWA:** Installable on Android Chrome ("Add to Home screen") and laptop browser with light & warm-ink dark reading modes.

## Zero-Cost Deployment Guide (GitHub Pages + Free Gemini API)

1. **Create a free GitHub repository** and push this folder (`sebi-master-pwa`).
2. **Get a free Gemini API key** from [Google AI Studio](https://aistudio.google.com) (free tier — ₹0).
3. **Enable daily auto-generation:**
   - Repo **Settings → Secrets and variables → Actions → New repository secret**
   - Name: `GEMINI_API_KEY` | Value: your free key
   - GitHub Actions runs automatically every morning at **05:30 IST** (`00:00 UTC`), fetches free official RSS feeds (RBI, SEBI, PIB, ET Markets), generates `data/days/day-XX.json`, validates it, and commits it.
   - Trigger any day manually from the **Actions** tab → *Daily SEBI Grade A Capsule & Quiz Update* → *Run workflow*.
4. **Enable free hosting (GitHub Pages):**
   - Repo **Settings → Pages → Source: Deploy from a branch → `main` / `/ (root)`**.
   - Open your live `https://<username>.github.io/<repo>/` URL on both laptop and Android!
5. **Enable live Descriptive English grading in the browser:**
   - Open the app → click **⚙ Settings** → paste your free `GEMINI_API_KEY`. It stays strictly inside your own browser's `localStorage` and is never committed anywhere.

## Local Preview & Validation
```bash
# Validate generated JSON files
python3 scripts/validate_questions.py

# Regenerate the 45-day roadmap from plan script
python3 scripts/build_plan.py

# Preview locally
python3 -m http.server 8080
```
