// Quiz & Phase 1 Paper 1 Exam Simulator Hub (v3 — Textbook KaTeX, Pace Insights, Keyboard Shortcuts & Formula Vault)
// Modes: Subject Drill (Practice Instant Explain | Exam Timed) + Phase 1 Paper 1 Mock Simulator (25 GA + 25 Q + 25 R)

import {
  loadCumulativePool,
  toggleFlagQuestion,
  toggleBookmarkQuestion,
  recordQuestionResult,
  recordQuizAttempt,
  getOverallQuizStats,
} from './data-loader.js';
import { escHtml as esc, renderMathText } from './math-render.js';
import { openFormulaDrawer } from './formula-drawer.js';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const SUBJ_META = {
  ga: { label: 'General Awareness', short: 'GA' },
  quant: { label: 'Quantitative Aptitude', short: 'Quant' },
  reasoning: { label: 'Reasoning Ability', short: 'Reasoning' },
};

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function fmtClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function renderRadialRing(pct, label, sub) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 42;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - clamped / 100);
  const color = clamped >= 30 ? 'var(--accent)' : 'var(--redpen)';
  return `
    <div class="radial-wrap">
      <svg class="radial-svg" viewBox="0 0 100 100" aria-hidden="true">
        <circle class="radial-track" cx="50" cy="50" r="${r}" />
        <circle class="radial-arc" cx="50" cy="50" r="${r}" stroke="${color}"
          stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" />
      </svg>
      <div class="radial-center">
        <span class="radial-pct">${clamped}%</span>
        <span class="radial-lbl">${esc(label)}</span>
      </div>
    </div>
    ${sub ? `<div class="summary-meta" style="margin-top:0.35rem;">${esc(sub)}</div>` : ''}
  `;
}

let activeTimer = null;
let activeKeyHandler = null;

export function stopQuizTimer() {
  if (activeTimer) {
    clearInterval(activeTimer);
    activeTimer = null;
  }
  if (activeKeyHandler) {
    window.removeEventListener('keydown', activeKeyHandler);
    activeKeyHandler = null;
  }
}

export async function renderQuizHub(container, {
  plan,
  availableDays,
  state,
  initialConfig = {},
  onProgressChange,
  showToast,
}) {
  stopQuizTimer();

  const maxAvailDay = Math.max(...availableDays, 1);
  let hubMode = initialConfig.hubMode || 'drill';
  let subject = initialConfig.subject || 'quant';
  let cutoffDay = Math.min(initialConfig.cutoffDay || state.currentDay || maxAvailDay, maxAvailDay);
  if (!availableDays.some((d) => d <= cutoffDay)) cutoffDay = maxAvailDay;

  let diffFilter = 'all';
  let qCount = 15;
  let quizMode = 'practice';
  let onlySelectedDay = false;

  let pools = await loadCumulativePool(availableDays, cutoffDay);
  let session = null;

  async function refreshPoolsForCutoff() {
    pools = await loadCumulativePool(availableDays, cutoffDay);
  }

  function filterSubjectPool(subj, dayOnly = onlySelectedDay) {
    return (pools[subj] || []).filter((q) => {
      if (dayOnly && q.day !== cutoffDay) return false;
      return diffFilter === 'all' || q.difficulty === diffFilter;
    });
  }

  function countSubjectPool(subj, dayOnly = onlySelectedDay) {
    return (pools[subj] || []).filter((q) => !dayOnly || q.day === cutoffDay).length;
  }

  function selectQuizQuestions(activePool, desiredCount) {
    const targetN = desiredCount === 'all' ? activePool.length : Math.min(desiredCount, activePool.length);
    return shuffle(activePool).slice(0, targetN);
  }

  function getQuestionSeconds(idx) {
    if (!session || idx === undefined) return 0;
    const base = session.qTimes[idx] || 0;
    if (
      !session.submitted &&
      idx === session.currentIdx &&
      session.responses[idx] === undefined &&
      session.qEnteredAt !== null
    ) {
      return base + Math.max(0, (Date.now() - session.qEnteredAt) / 1000);
    }
    return base;
  }

  function stampCurrentQTime() {
    if (!session || session.submitted || session.qEnteredAt === null) return;
    if (session.responses[session.currentIdx] !== undefined) {
      session.qEnteredAt = null;
      return;
    }
    const now = Date.now();
    const delta = Math.max(0, (now - session.qEnteredAt) / 1000);
    session.qTimes[session.currentIdx] = (session.qTimes[session.currentIdx] || 0) + delta;
    session.qEnteredAt = now;
  }

  function goToQuestion(nextIdx) {
    if (!session) return;
    stampCurrentQTime();
    session.currentIdx = Math.max(0, Math.min(session.questions.length - 1, nextIdx));
    session.qEnteredAt = session.responses[session.currentIdx] === undefined ? Date.now() : null;
    renderRunner();
  }

  function startSession({ label, mode, questions, timeSec = 0, isMock = false, cutoffUsed = cutoffDay }) {
    if (!questions.length) {
      if (showToast) showToast('No matching questions available in Days 1–' + cutoffUsed + '.');
      return;
    }
    stopQuizTimer();
    session = {
      label,
      mode,
      isMock,
      cutoffDay: cutoffUsed,
      questions,
      currentIdx: 0,
      responses: {},
      reviewed: {},
      solTabs: {},
      qTimes: {},          // { [idx]: accumulated seconds }
      qEnteredAt: Date.now(),
      submitted: false,
      timeLimitSec: timeSec,
      secondsLeft: timeSec,
      startedAt: Date.now(),
      finishedElapsedSec: 0,
    };

    // Unified 1-second ticker: updates countdown (Exam/Mock) AND live per-question pace pill (paused once answered)!
    activeTimer = setInterval(() => {
      if (!session || session.submitted) {
        stopQuizTimer();
        return;
      }
      const qSec = Math.floor(getQuestionSeconds(session.currentIdx));
      const paceEl = container.querySelector('#q-pace-pill');
      if (paceEl) {
        paceEl.textContent = `⏱ ${qSec}s`;
        paceEl.classList.toggle('redpen', qSec > 45);
      }

      if ((mode === 'exam' || mode === 'mock') && timeSec > 0) {
        session.secondsLeft -= 1;
        const el = container.querySelector('#runner-timer');
        if (el) {
          el.textContent = fmtClock(session.secondsLeft);
          el.classList.toggle('urgent', session.secondsLeft <= 60);
        }
        if (session.secondsLeft <= 0) {
          stopQuizTimer();
          if (showToast) showToast('Time is up — submitting automatically!');
          submitSession();
        }
      }
    }, 1000);

    // Desktop keyboard shortcuts for rapid exam-grade practice
    activeKeyHandler = (e) => {
      if (!session || session.submitted) return;
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (document.getElementById('formula-drawer')?.open) return;

      const key = e.key.toLowerCase();
      const idx = session.currentIdx;
      const q = session.questions[idx];
      const isPractice = session.mode === 'practice';
      const locked = isPractice && session.responses[idx] !== undefined;

      const optMap = { '1': 0, '2': 1, '3': 2, '4': 3, '5': 4, a: 0, b: 1, c: 2, d: 3, e: 4 };
      if (key in optMap && !locked && optMap[key] < q.options.length) {
        e.preventDefault();
        stampCurrentQTime();
        const opt = optMap[key];
        session.responses[idx] = opt;
        session.qEnteredAt = null;
        if (isPractice) {
          recordQuestionResult(state, q, opt === q.correct_index);
          if (onProgressChange) onProgressChange();
        }
        renderRunner();
      } else if (e.key === 'ArrowRight') {
        if (idx < session.questions.length - 1) { e.preventDefault(); goToQuestion(idx + 1); }
      } else if (e.key === 'ArrowLeft') {
        if (idx > 0) { e.preventDefault(); goToQuestion(idx - 1); }
      } else if (key === 'f') {
        e.preventDefault();
        const on = toggleFlagQuestion(state, q.qKey);
        if (showToast) showToast(on ? 'Question flagged.' : 'Flag removed.');
        renderRunner();
      } else if (key === 'b') {
        e.preventDefault();
        const on = toggleBookmarkQuestion(state, q.qKey);
        if (showToast) showToast(on ? 'Question bookmarked.' : 'Bookmark removed.');
        if (onProgressChange) onProgressChange();
        renderRunner();
      } else if (key === 's' && locked && q.hasDualSolution) {
        e.preventDefault();
        session.solTabs[idx] = (session.solTabs[idx] || 'shortcut') === 'shortcut' ? 'detailed' : 'shortcut';
        renderRunner();
      } else if (key === 'm' && !isPractice) {
        e.preventDefault();
        session.reviewed[idx] = !session.reviewed[idx];
        if (session.reviewed[idx] && idx < session.questions.length - 1) goToQuestion(idx + 1);
        else renderRunner();
      }
    };
    window.addEventListener('keydown', activeKeyHandler);

    renderRunner();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function submitSession() {
    if (!session || session.submitted) return;
    stampCurrentQTime();
    stopQuizTimer();
    session.submitted = true;
    session.finishedElapsedSec = Math.max(1, Math.round((Date.now() - session.startedAt) / 1000));

    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    const perSubj = { ga: { c: 0, w: 0, s: 0, t: 0 }, quant: { c: 0, w: 0, s: 0, t: 0 }, reasoning: { c: 0, w: 0, s: 0, t: 0 } };

    session.questions.forEach((q, idx) => {
      const chosen = session.responses[idx];
      const b = perSubj[q.subject] || (perSubj[q.subject] = { c: 0, w: 0, s: 0, t: 0 });
      b.t += 1;
      if (chosen === undefined) {
        skipped += 1;
        b.s += 1;
      } else {
        const isOk = chosen === q.correct_index;
        if (session.mode !== 'practice') {
          recordQuestionResult(state, q, isOk);
        }
        if (isOk) {
          correct += 1;
          b.c += 1;
        } else {
          wrong += 1;
          b.w += 1;
        }
      }
    });

    const total = session.questions.length;
    const netScore = +(correct - wrong * 0.25).toFixed(2);
    const pct = total > 0 ? Math.round((Math.max(0, netScore) / total) * 100) : 0;
    const attempted = correct + wrong;
    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
    const totalSolveSec = session.questions.reduce(
      (sum, _, idx) => sum + (session.responses[idx] !== undefined ? (session.qTimes[idx] || 0) : 0),
      0
    );
    const avgSec = attempted > 0 ? Math.round(totalSolveSec / attempted) : Math.round(session.finishedElapsedSec / Math.max(1, total));

    let slowestIdx = 0;
    let slowestSec = 0;
    Object.entries(session.qTimes).forEach(([k, v]) => {
      if (v > slowestSec) { slowestSec = Math.round(v); slowestIdx = Number(k); }
    });

    session.summary = { total, correct, wrong, skipped, netScore, pct, accuracy, avgSec, slowestIdx, slowestSec, perSubj };

    recordQuizAttempt(state, {
      mode: session.mode,
      label: session.label,
      subject: session.isMock ? 'all' : subject,
      cutoffDay: session.cutoffDay,
      total,
      correct,
      wrong,
      skipped,
      netScore,
      pct,
      accuracy,
      timeSec: session.finishedElapsedSec,
    });

    if (onProgressChange) onProgressChange();
    renderSummary();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderSetup() {
    stopQuizTimer();
    const readyDays = availableDays.filter((d) => d <= maxAvailDay);
    const fullPool = filterSubjectPool(subject, false);
    const basePool = filterSubjectPool(subject, onlySelectedDay);
    const dayXCount = fullPool.filter((q) => q.day === cutoffDay).length;
    const earlierCount = fullPool.filter((q) => q.day < cutoffDay).length;
    const missedInPool = basePool.filter((q) => state.questionStats[q.qKey]?.lastCorrect === false);
    const flaggedInPool = basePool.filter((q) => state.flaggedQs.includes(q.qKey));
    const bmInPool = basePool.filter((q) => state.bookmarkedQs.includes(q.qKey));
    const totalAllSubjects = pools.ga.length + pools.quant.length + pools.reasoning.length;
    const rangeLabel = onlySelectedDay ? `Day ${cutoffDay} only` : `Days 1–${cutoffDay}`;

    const mockGA = Math.min(25, pools.ga.length);
    const mockQ = Math.min(25, pools.quant.length);
    const mockR = Math.min(25, pools.reasoning.length);
    const mockTotal = mockGA + mockQ + mockR;
    const mockMins = Math.max(5, Math.round(mockTotal * 0.6));

    const overall = getOverallQuizStats(state);

    container.innerHTML = `
      <section class="section-card">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
          <div>
            <h1 style="font-size:1.65rem;margin-bottom:0.2rem;">Quiz &amp; Exam Simulator</h1>
            <p style="font-size:0.86rem;color:var(--muted);margin:0;">Strict cumulative 5-option MCQs (+1 / −0.25) · Uniform A–E balance · Textbook KaTeX math.</p>
          </div>
          <div style="display:flex;gap:0.45rem;align-items:center;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm" id="btn-hub-formulas" title="Open Speed Math & Logic Formula Vault">∑ Formula Vault</button>
            <span class="pill accent">${totalAllSubjects} MCQs offline</span>
          </div>
        </div>

        <div class="seg-group" style="margin-top:1rem;">
          <button type="button" class="seg-btn ${hubMode === 'drill' ? 'active' : ''}" data-hub="drill">Subject Drill (Cumulative)</button>
          <button type="button" class="seg-btn ${hubMode === 'mock' ? 'active' : ''}" data-hub="mock">Mock Simulator (Phase 1 P1)</button>
        </div>
      </section>

      ${hubMode === 'drill' ? `
        <section class="section-card">
          <div class="form-field">
            <label class="form-label" for="qz-subject">Subject</label>
            <select id="qz-subject" class="form-select">
              <option value="ga" ${subject === 'ga' ? 'selected' : ''}>General Awareness (${countSubjectPool('ga')} MCQs)</option>
              <option value="quant" ${subject === 'quant' ? 'selected' : ''}>Quantitative Aptitude (${countSubjectPool('quant')} MCQs · Textbook KaTeX)</option>
              <option value="reasoning" ${subject === 'reasoning' ? 'selected' : ''}>Reasoning Ability (${countSubjectPool('reasoning')} MCQs · Dual Solutions)</option>
            </select>
          </div>

          <div class="form-field">
            <label class="form-label" for="qz-cutoff">Cutoff Day X (${onlySelectedDay ? `Only Day ${cutoffDay}` : `Days 1–${cutoffDay}`})</label>
            <select id="qz-cutoff" class="form-select">
              ${readyDays.map((d) => `<option value="${d}" ${d === cutoffDay ? 'selected' : ''}>Up to Day ${d} ★ (MCQs ready)</option>`).join('')}
            </select>
          </div>

          <div class="form-field">
            <span class="form-label">Difficulty Filter</span>
            <div class="seg-group">
              ${['all', 'moderate', 'hard'].map((df) => `
                <button type="button" class="seg-btn ${diffFilter === df ? 'active' : ''}" data-diff="${df}">${df === 'all' ? 'All' : df[0].toUpperCase() + df.slice(1)}</button>
              `).join('')}
            </div>
          </div>

          <div class="form-field">
            <span class="form-label">Question Count</span>
            <div class="seg-group">
              ${[10, 15, 20, 'all'].map((cnt) => `
                <button type="button" class="seg-btn ${qCount === cnt ? 'active' : ''}" data-count="${cnt}">${cnt === 'all' ? 'All' : cnt}</button>
              `).join('')}
            </div>
          </div>

          <div class="form-field">
            <span class="form-label">Quiz Mode</span>
            <div class="seg-group">
              <button type="button" class="seg-btn ${quizMode === 'practice' ? 'active' : ''}" data-qmode="practice">Practice (Instant Explain)</button>
              <button type="button" class="seg-btn ${quizMode === 'exam' ? 'active' : ''}" data-qmode="exam">Exam (Timed, +1/−0.25)</button>
            </div>
          </div>

          <label class="checkbox-row">
            <input type="checkbox" id="qz-only-day" ${onlySelectedDay ? 'checked' : ''} />
            <span><strong>Only Day ${cutoffDay}:</strong> ${onlySelectedDay
              ? `Showing only Day ${cutoffDay} questions (${dayXCount} available). Uncheck for a mix from Days 1–${cutoffDay}.`
              : `Check this to show only Day ${cutoffDay} questions. Unchecked = mix of questions up to Day ${cutoffDay}.`}</span>
          </label>

          <div class="pool-box">
            <strong>${basePool.length} question${basePool.length === 1 ? '' : 's'} available strictly from ${rangeLabel} (${SUBJ_META[subject].short})</strong>
            <span>${onlySelectedDay
              ? (basePool.length === 0
                ? `No ${SUBJ_META[subject].short} questions added for Day ${cutoffDay} yet — say "Generate next day" or uncheck Only Day ${cutoffDay}.`
                : `Day ${cutoffDay} only: ${basePool.length} · Missed queue: ${missedInPool.length} · Flagged: ${flaggedInPool.length} · Bookmarked: ${bmInPool.length}`)
              : `Day ${cutoffDay}: ${dayXCount} · Earlier days: ${earlierCount} · Missed queue: ${missedInPool.length} · Flagged: ${flaggedInPool.length} · Bookmarked: ${bmInPool.length}`}</span>
          </div>

          <div class="quick-actions">
            <button type="button" class="btn btn-primary" id="btn-start-drill" ${basePool.length === 0 ? 'disabled' : ''}>
              ${quizMode === 'practice' ? 'Start Practice Quiz' : 'Start Timed Exam'}
            </button>
            <button type="button" class="btn" id="btn-retry-missed" ${missedInPool.length === 0 ? 'disabled' : ''}>Retry Missed (${missedInPool.length})</button>
            <button type="button" class="btn" id="btn-start-flagged" ${flaggedInPool.length === 0 ? 'disabled' : ''}>Flagged (${flaggedInPool.length})</button>
            <button type="button" class="btn" id="btn-start-bm" ${bmInPool.length === 0 ? 'disabled' : ''}>Bookmarked (${bmInPool.length})</button>
          </div>
        </section>
      ` : `
        <section class="section-card">
          <div class="form-field">
            <label class="form-label" for="mock-cutoff">Draw Mock Questions From Days 1–X</label>
            <select id="mock-cutoff" class="form-select">
              ${readyDays.map((d) => `<option value="${d}" ${d === cutoffDay ? 'selected' : ''}>Up to Day ${d} ★ (MCQs ready)</option>`).join('')}
            </select>
          </div>

          <div class="mock-grid">
            <div class="mock-card">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.4rem;">
                <h2 style="font-size:1.3rem;margin:0;">Phase 1 · Paper 1 Screening Mock</h2>
                <span class="pill accent">30% Cut-off · +1 / −0.25</span>
              </div>
              <p style="font-size:0.88rem;color:var(--ink-soft);margin:0.4rem 0 0;">
                Combined simulation of <strong>GA + Quant + Reasoning</strong> (full target: 25 each = 75 Qs / 45 min). When early days have fewer than 25 in a section, all available unique MCQs are pulled and the timer scales automatically.
              </p>
              <div class="mock-card-meta">
                <span class="pill brass">GA: ${mockGA}/25</span>
                <span class="pill brass">Quant: ${mockQ}/25</span>
                <span class="pill brass">Reasoning: ${mockR}/25</span>
                <span class="pill">Total: ${mockTotal} Qs · ${mockMins} min</span>
              </div>
              <button type="button" class="btn btn-primary" id="btn-start-mock" ${mockTotal === 0 ? 'disabled' : ''}>
                Start ${mockTotal}-Q Screening Mock (${mockMins} min) →
              </button>
            </div>
          </div>
        </section>
      `}

      <section class="section-card">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
          <h2 style="font-size:1.2rem;margin:0;">Cumulative Accuracy &amp; Weak Queue</h2>
          <span class="pill">${overall.attempts} answered · ${overall.accuracy === null ? 'No data yet' : `${overall.accuracy}% accuracy`}</span>
        </div>

        <div class="acc-list">
          ${['ga', 'quant', 'reasoning'].map((s) => {
            const st = getOverallQuizStats(state, s);
            const pct = st.accuracy || 0;
            return `
              <div class="acc-row">
                <div class="acc-row-top">
                  <span>${SUBJ_META[s].label}</span>
                  <span>${st.accuracy === null ? '—' : `${st.accuracy}% (${st.correct}/${st.attempts})`} · Missed: ${st.missedQueue}</span>
                </div>
                <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
              </div>
            `;
          }).join('')}
        </div>

        ${state.quizAttempts.length > 0 ? `
          <div style="margin-top:1.15rem;">
            <span class="form-label">Recent Attempts</span>
            <div class="acc-list">
              ${state.quizAttempts.slice(0, 6).map((a) => `
                <div class="acc-row" style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                  <div>
                    <strong style="font-size:0.86rem;">${esc(a.label)}</strong>
                    <div style="font-size:0.74rem;font-family:var(--font-mono);color:var(--muted);">${esc(a.mode.toUpperCase())} · ${a.correct}✓ ${a.wrong}✕ ${a.skipped} skip · ${fmtClock(a.timeSec)}</div>
                  </div>
                  <span class="pill ${a.pct >= 30 ? 'accent' : 'redpen'}">${a.netScore}/${a.total} (${a.pct}%)</span>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </section>
    `;

    container.querySelector('#btn-hub-formulas').addEventListener('click', () => {
      openFormulaDrawer(subject === 'reasoning' ? 'logic' : 'fractions');
    });

    container.querySelectorAll('[data-hub]').forEach((b) => {
      b.addEventListener('click', () => { hubMode = b.dataset.hub; renderSetup(); });
    });

    if (hubMode === 'drill') {
      container.querySelector('#qz-subject').addEventListener('change', (e) => {
        subject = e.target.value;
        renderSetup();
      });
      container.querySelector('#qz-cutoff').addEventListener('change', async (e) => {
        cutoffDay = Number(e.target.value);
        await refreshPoolsForCutoff();
        renderSetup();
      });
      container.querySelectorAll('[data-diff]').forEach((b) => {
        b.addEventListener('click', () => { diffFilter = b.dataset.diff; renderSetup(); });
      });
      container.querySelectorAll('[data-count]').forEach((b) => {
        b.addEventListener('click', () => {
          qCount = b.dataset.count === 'all' ? 'all' : Number(b.dataset.count);
          renderSetup();
        });
      });
      container.querySelectorAll('[data-qmode]').forEach((b) => {
        b.addEventListener('click', () => { quizMode = b.dataset.qmode; renderSetup(); });
      });
      container.querySelector('#qz-only-day').addEventListener('change', (e) => {
        onlySelectedDay = e.target.checked;
        renderSetup();
      });

      container.querySelector('#btn-start-drill').addEventListener('click', () => {
        const selected = selectQuizQuestions(basePool, qCount);
        const timerSec = quizMode === 'exam' ? Math.max(60, Math.round(selected.length * 36)) : 0;
        const scopeText = onlySelectedDay ? `Day ${cutoffDay} Only` : `Days 1–${cutoffDay}`;
        startSession({
          label: `${SUBJ_META[subject].label} (${scopeText})`,
          mode: quizMode,
          questions: selected,
          timeSec: timerSec,
          isMock: false,
          cutoffUsed: cutoffDay,
        });
      });
      container.querySelector('#btn-retry-missed').addEventListener('click', () => {
        const scopeText = onlySelectedDay ? `Day ${cutoffDay} Only` : `Days 1–${cutoffDay}`;
        startSession({ label: `${SUBJ_META[subject].short} Missed Queue (${scopeText})`, mode: 'practice', questions: shuffle(missedInPool), timeSec: 0 });
      });
      container.querySelector('#btn-start-flagged').addEventListener('click', () => {
        const scopeText = onlySelectedDay ? `Day ${cutoffDay} Only` : `Days 1–${cutoffDay}`;
        startSession({ label: `${SUBJ_META[subject].short} Flagged (${scopeText})`, mode: 'practice', questions: shuffle(flaggedInPool), timeSec: 0 });
      });
      container.querySelector('#btn-start-bm').addEventListener('click', () => {
        const scopeText = onlySelectedDay ? `Day ${cutoffDay} Only` : `Days 1–${cutoffDay}`;
        startSession({ label: `${SUBJ_META[subject].short} Bookmarked (${scopeText})`, mode: 'practice', questions: shuffle(bmInPool), timeSec: 0 });
      });
    } else {
      container.querySelector('#mock-cutoff').addEventListener('change', async (e) => {
        cutoffDay = Number(e.target.value);
        await refreshPoolsForCutoff();
        renderSetup();
      });
      container.querySelector('#btn-start-mock').addEventListener('click', () => {
        const pickGA = shuffle(pools.ga).slice(0, 25);
        const pickQ = shuffle(pools.quant).slice(0, 25);
        const pickR = shuffle(pools.reasoning).slice(0, 25);
        const combined = [...pickGA, ...pickQ, ...pickR];
        const timeSec = Math.max(300, Math.round(combined.length * 36));
        startSession({
          label: `Phase 1 Paper 1 Mock (Days 1–${cutoffDay})`,
          mode: 'mock',
          questions: combined,
          timeSec,
          isMock: true,
          cutoffUsed: cutoffDay,
        });
      });
    }
  }

  function renderRunner() {
    const idx = session.currentIdx;
    const q = session.questions[idx];
    const total = session.questions.length;
    const chosen = session.responses[idx];
    const answeredCount = Object.keys(session.responses).length;
    const isPractice = session.mode === 'practice';
    const isFlagged = state.flaggedQs.includes(q.qKey);
    const isBM = state.bookmarkedQs.includes(q.qKey);
    const solMode = session.solTabs[idx] || 'shortcut';
    const revealNow = isPractice && chosen !== undefined;
    const qSec = Math.floor(getQuestionSeconds(idx));

    container.innerHTML = `
      <div class="runner-bar">
        <div>
          <h2 class="runner-title">${esc(session.label)}</h2>
          <div class="runner-sub">
            ${isPractice ? 'Practice Mode (Instant Explain)' : session.mode === 'mock' ? 'Phase 1 Mock (+1 / −0.25)' : 'Exam Mode (Timed, +1 / −0.25)'} · Q ${idx + 1} of ${total} · ${answeredCount} answered
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:0.45rem;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" id="btn-runner-formulas" title="Speed Math & Logic Vault">∑ Formulas</button>
          ${!isPractice ? `<span class="timer-pill ${session.secondsLeft <= 60 ? 'urgent' : ''}" id="runner-timer">${fmtClock(session.secondsLeft)}</span>` : ''}
          <button type="button" class="btn btn-primary btn-sm" id="btn-submit-quiz">
            ${isPractice ? 'Finish & Summary' : 'Submit & View Answers'}
          </button>
        </div>
      </div>

      <div class="runner-layout">
        <article class="q-card-focus">
          <div class="q-card-top">
            <div class="q-pills">
              <span class="pill accent">Q${idx + 1} / ${total}</span>
              <span class="pill">${SUBJ_META[q.subject]?.short || q.subject}</span>
              <span class="pill">Day ${q.day}</span>
              <span class="pill brass">${esc(q.difficulty)}</span>
              <span class="pill ${qSec > 45 ? 'redpen' : ''}" id="q-pace-pill" title="Time spent on this question (target ≤ 36s)">⏱ ${qSec}s</span>
            </div>
            <div class="q-icon-actions">
              <button type="button" class="icon-btn ${isFlagged ? 'active-flag' : ''}" id="btn-q-flag" title="Flag question (F)" aria-label="Flag question">⚑</button>
              <button type="button" class="icon-btn ${isBM ? 'active-bm' : ''}" id="btn-q-bm" title="Bookmark question (B)" aria-label="Bookmark question">${isBM ? '★' : '☆'}</button>
            </div>
          </div>

          <div class="q-stem">${renderMathText(q.question)}</div>

          <div class="options-stack">
            ${q.options.map((opt, optIdx) => {
              const cls = ['opt-card'];
              if (revealNow) {
                if (optIdx === q.correct_index) cls.push('is-correct');
                else if (optIdx === chosen && chosen !== q.correct_index) cls.push('is-wrong');
              } else if (chosen === optIdx) {
                cls.push('selected');
              }
              return `
                <button type="button" class="${cls.join(' ')}" data-opt="${optIdx}" ${revealNow ? 'disabled' : ''}>
                  <span class="opt-badge">${LETTERS[optIdx] || optIdx + 1}</span>
                  <span class="opt-text">${renderMathText(opt)}</span>
                </button>
              `;
            }).join('')}
          </div>

          ${revealNow ? `
            <div class="sol-box">
              <div style="font-family:var(--font-mono);font-size:0.78rem;font-weight:700;margin-bottom:0.6rem;color:${chosen === q.correct_index ? 'var(--accent)' : 'var(--redpen)'};">
                ${chosen === q.correct_index ? '✓ Correct (+1.00)' : `✕ Wrong (−0.25) · Correct Answer: ${LETTERS[q.correct_index]}`}
              </div>
              ${q.hasDualSolution ? `
                <div class="sol-tabs">
                  <button type="button" class="sol-tab ${solMode === 'shortcut' ? 'active' : ''}" data-sol="shortcut">⚡ Shortcut Method</button>
                  <button type="button" class="sol-tab ${solMode === 'detailed' ? 'active' : ''}" data-sol="detailed">Detailed Explanation</button>
                </div>
                <div class="sol-content ${solMode}">${renderMathText(solMode === 'shortcut' ? (q.shortcut_method || q.explanation) : (q.detailed_explanation || q.explanation))}</div>
              ` : `
                <div class="sol-content detailed">${renderMathText(q.explanation || q.detailed_explanation || '')}</div>
              `}
            </div>
          ` : ''}

          <div class="runner-footer">
            <button type="button" class="btn btn-sm" id="btn-prev-q" ${idx === 0 ? 'disabled' : ''}>‹ Previous</button>
            <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
              ${!isPractice ? `<button type="button" class="btn btn-sm btn-review" id="btn-mark-review">${session.reviewed[idx] ? 'Unmark Review' : 'Mark for Review & Next'}</button>` : ''}
              ${chosen !== undefined && !isPractice ? `<button type="button" class="btn btn-sm btn-ghost" id="btn-clear-q">Clear</button>` : ''}
              <button type="button" class="btn btn-sm btn-primary" id="btn-next-q">${idx < total - 1 ? 'Next Question ›' : 'Review Palette'}</button>
            </div>
          </div>

          <div class="kbd-bar">
            <span><kbd>A</kbd>–<kbd>E</kbd> / <kbd>1</kbd>–<kbd>5</kbd> Pick</span>
            <span><kbd>←</kbd> <kbd>→</kbd> Navigate</span>
            <span><kbd>F</kbd> Flag</span>
            <span><kbd>B</kbd> Bookmark</span>
            ${isPractice ? '<span><kbd>S</kbd> Shortcut/Detailed</span>' : '<span><kbd>M</kbd> Review</span>'}
          </div>
        </article>

        <aside class="palette-card">
          <div class="palette-head">
            <span>Question Palette (${answeredCount}/${total})</span>
            <button type="button" class="btn btn-sm btn-ghost" id="btn-exit-quiz" style="padding:0.2rem 0.45rem;">Exit</button>
          </div>
          <div class="palette-grid">
            ${session.questions.map((_, i) => {
              const isAns = session.responses[i] !== undefined;
              const isRev = !!session.reviewed[i];
              let cls = 'p-btn';
              if (isAns && isRev) cls += ' answered-reviewed';
              else if (isAns) cls += ' answered';
              else if (isRev) cls += ' reviewed';
              if (i === idx) cls += ' current';
              return `<button type="button" class="${cls}" data-jump="${i}">${i + 1}</button>`;
            }).join('')}
          </div>
          <div class="palette-legend">
            <span class="leg-item"><span class="leg-dot ans"></span>Answered</span>
            <span class="leg-item"><span class="leg-dot"></span>Unvisited</span>
            ${!isPractice ? `
              <span class="leg-item"><span class="leg-dot rev"></span>Marked</span>
              <span class="leg-item"><span class="leg-dot both"></span>Ans + Marked</span>
            ` : ''}
          </div>
        </aside>
      </div>
    `;

    container.querySelector('#btn-runner-formulas').addEventListener('click', () => {
      openFormulaDrawer(q.subject === 'reasoning' ? 'logic' : 'fractions');
    });

    container.querySelectorAll('[data-opt]:not(:disabled)').forEach((btn) => {
      btn.addEventListener('click', () => {
        stampCurrentQTime();
        const opt = Number(btn.dataset.opt);
        session.responses[idx] = opt;
        session.qEnteredAt = null;
        if (isPractice) {
          recordQuestionResult(state, q, opt === q.correct_index);
          if (onProgressChange) onProgressChange();
        }
        renderRunner();
      });
    });

    container.querySelectorAll('[data-sol]').forEach((tab) => {
      tab.addEventListener('click', () => {
        session.solTabs[idx] = tab.dataset.sol;
        renderRunner();
      });
    });

    container.querySelector('#btn-q-flag').addEventListener('click', () => {
      const on = toggleFlagQuestion(state, q.qKey);
      if (showToast) showToast(on ? 'Question flagged for review.' : 'Flag removed.');
      renderRunner();
    });

    container.querySelector('#btn-q-bm').addEventListener('click', () => {
      const on = toggleBookmarkQuestion(state, q.qKey);
      if (showToast) showToast(on ? 'Question bookmarked.' : 'Bookmark removed.');
      if (onProgressChange) onProgressChange();
      renderRunner();
    });

    container.querySelector('#btn-prev-q').addEventListener('click', () => {
      if (idx > 0) goToQuestion(idx - 1);
    });
    container.querySelector('#btn-next-q').addEventListener('click', () => {
      if (idx < total - 1) goToQuestion(idx + 1);
      else container.querySelector('.palette-card')?.scrollIntoView({ behavior: 'smooth' });
    });

    const revBtn = container.querySelector('#btn-mark-review');
    if (revBtn) {
      revBtn.addEventListener('click', () => {
        session.reviewed[idx] = !session.reviewed[idx];
        if (session.reviewed[idx] && idx < total - 1) goToQuestion(idx + 1);
        else renderRunner();
      });
    }

    const clrBtn = container.querySelector('#btn-clear-q');
    if (clrBtn) {
      clrBtn.addEventListener('click', () => {
        delete session.responses[idx];
        session.qEnteredAt = Date.now();
        renderRunner();
      });
    }

    container.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => goToQuestion(Number(btn.dataset.jump)));
    });

    container.querySelector('#btn-submit-quiz').addEventListener('click', submitSession);
    container.querySelector('#btn-exit-quiz').addEventListener('click', () => {
      stopQuizTimer();
      session = null;
      renderSetup();
    });
  }

  function renderSummary() {
    const sm = session.summary;
    const passed = sm.pct >= 30;
    const paceOk = sm.avgSec <= 36;
    const activeFilter = session.reviewFilter || 'all';

    const classified = session.questions.map((q, idx) => {
      const chosen = session.responses[idx];
      const status = chosen === undefined ? 'skipped' : chosen === q.correct_index ? 'correct' : 'wrong';
      return { q, idx, chosen, status };
    });
    const filtered = activeFilter === 'all' ? classified : classified.filter((item) => item.status === activeFilter);

    const filterLabelMap = {
      all: `All (${sm.total})`,
      correct: `Correct (${sm.correct})`,
      wrong: `Wrong (${sm.wrong})`,
      skipped: `Skipped (${sm.skipped})`,
    };

    const setFilterAndScroll = (nextFilter, shouldScroll = false) => {
      session.reviewFilter = nextFilter;
      renderSummary();
      if (shouldScroll) {
        container.querySelector('#review-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };

    container.innerHTML = `
      <section class="section-card summary-hero">
        <span class="pill ${passed ? 'accent' : 'redpen'}">${passed ? '✓ Above 30% Qualifying Cut-off' : 'Below 30% Cut-off'}</span>
        <div class="eyebrow" style="margin-top:0.75rem;">${esc(session.label)}</div>

        <div class="summary-top-row">
          ${renderRadialRing(sm.pct, 'Net %', '')}
          <div style="text-align:left;">
            <div class="summary-score" style="margin:0 0 0.25rem;">${sm.netScore} / ${sm.total}</div>
            <div class="summary-meta" style="margin:0;">
              ${sm.accuracy}% accuracy · Total ${fmtClock(session.finishedElapsedSec)} · Marking +1 / −0.25
            </div>
            <div style="display:flex;gap:0.4rem;flex-wrap:wrap;margin-top:0.55rem;">
              <span class="pill ${paceOk ? 'accent' : 'brass'}">Pace: ${sm.avgSec}s / Q (Target ≤ 36s)</span>
              ${sm.slowestSec > 0 ? `<span class="pill">Slowest: Q${sm.slowestIdx + 1} (${sm.slowestSec}s)</span>` : ''}
            </div>
          </div>
        </div>

        <div class="stat-tiles" role="group" aria-label="Filter reviewed questions by result">
          <button type="button" class="stat-tile stat-tile-filter is-filter-correct ${activeFilter === 'correct' ? 'is-active' : ''}" data-review-filter="correct" aria-pressed="${activeFilter === 'correct'}">
            <div class="stat-tile-num" style="color:var(--accent);">+${sm.correct}</div>
            <div class="stat-tile-label">Correct${activeFilter === 'correct' ? ' · Filtered' : ''}</div>
          </button>
          <button type="button" class="stat-tile stat-tile-filter is-filter-wrong ${activeFilter === 'wrong' ? 'is-active' : ''}" data-review-filter="wrong" aria-pressed="${activeFilter === 'wrong'}">
            <div class="stat-tile-num" style="color:var(--redpen);">−${(sm.wrong * 0.25).toFixed(2)}</div>
            <div class="stat-tile-label">${sm.wrong} Wrong${activeFilter === 'wrong' ? ' · Filtered' : ''}</div>
          </button>
          <button type="button" class="stat-tile stat-tile-filter is-filter-skipped ${activeFilter === 'skipped' ? 'is-active' : ''}" data-review-filter="skipped" aria-pressed="${activeFilter === 'skipped'}">
            <div class="stat-tile-num">${sm.skipped}</div>
            <div class="stat-tile-label">Skipped${activeFilter === 'skipped' ? ' · Filtered' : ''}</div>
          </button>
        </div>
        <div class="filter-hint">
          ${activeFilter === 'all'
            ? 'Tap Correct, Wrong, or Skipped above to filter the review below.'
            : `Showing ${filtered.length} ${activeFilter} question${filtered.length === 1 ? '' : 's'} — tap the active tile again to show all.`}
        </div>

        ${session.isMock ? `
          <div class="section-breakdown">
            ${['ga', 'quant', 'reasoning'].filter((s) => sm.perSubj[s]?.t > 0).map((s) => {
              const b = sm.perSubj[s];
              const net = +(b.c - b.w * 0.25).toFixed(2);
              return `
                <div class="stat-tile">
                  <div style="font-weight:700;font-size:0.86rem;">${SUBJ_META[s].label}</div>
                  <div style="font-family:var(--font-mono);font-size:1.05rem;font-weight:700;color:var(--accent);margin:0.18rem 0;">${net} / ${b.t}</div>
                  <div style="font-size:0.74rem;color:var(--muted);">${b.c}✓ · ${b.w}✕ · ${b.s} skip</div>
                </div>
              `;
            }).join('')}
          </div>
        ` : ''}

        <div style="display:flex;gap:0.55rem;justify-content:center;flex-wrap:wrap;margin-top:1.1rem;">
          <button type="button" class="btn btn-primary" id="btn-back-hub">Back to Quiz Hub</button>
          <button type="button" class="btn" id="btn-scroll-review">Jump to Review ↓</button>
        </div>
      </section>

      <section id="review-list" style="display:grid;gap:0.9rem;">
        <div class="review-head">
          <h2 style="font-size:1.35rem;margin:0;">Question-by-Question Review</h2>
          <div class="review-filter-pills" role="group" aria-label="Review filter">
            ${['all', 'correct', 'wrong', 'skipped'].map((key) => `
              <button type="button" class="review-filter-pill ${activeFilter === key ? `is-active is-${key}` : ''}" data-pill-filter="${key}" aria-pressed="${activeFilter === key}">${filterLabelMap[key]}</button>
            `).join('')}
          </div>
        </div>
        ${filtered.length === 0 ? `
          <div class="section-card" style="text-align:center;padding:1.65rem 1.25rem;">
            <p style="margin:0 0 0.85rem;color:var(--ink-soft);">No ${activeFilter} questions in this attempt.</p>
            <button type="button" class="btn btn-primary" data-pill-filter="all">Show All ${sm.total} Questions</button>
          </div>
        ` : filtered.map(({ q, idx, chosen }) => {
          const isBM = state.bookmarkedQs.includes(q.qKey);
          const isFl = state.flaggedQs.includes(q.qKey);
          const solMode = session.solTabs[idx] || 'shortcut';
          const tSpent = Math.round(session.qTimes[idx] || 0);
          return `
            <article class="q-card-focus">
              <div class="q-card-top">
                <div class="q-pills">
                  <span class="pill ${chosen === undefined ? '' : chosen === q.correct_index ? 'accent' : 'redpen'}">Q${idx + 1} · ${chosen === undefined ? 'Skipped' : chosen === q.correct_index ? '+1.00' : '−0.25'}</span>
                  <span class="pill">${SUBJ_META[q.subject]?.short}</span>
                  <span class="pill">Day ${q.day}</span>
                  ${tSpent > 0 ? `<span class="pill ${tSpent > 45 ? 'brass' : ''}">⏱ ${tSpent}s</span>` : ''}
                </div>
                <div class="q-icon-actions">
                  <button type="button" class="icon-btn ${isFl ? 'active-flag' : ''}" data-rev-flag="${idx}">⚑</button>
                  <button type="button" class="icon-btn ${isBM ? 'active-bm' : ''}" data-rev-bm="${idx}">${isBM ? '★' : '☆'}</button>
                </div>
              </div>
              <div class="q-stem" style="font-size:0.96rem;">${renderMathText(q.question)}</div>
              <div class="options-stack">
                ${q.options.map((opt, optIdx) => {
                  const cls = ['opt-card'];
                  if (optIdx === q.correct_index) cls.push('is-correct');
                  else if (optIdx === chosen && chosen !== q.correct_index) cls.push('is-wrong');
                  return `<div class="${cls.join(' ')}"><span class="opt-badge">${LETTERS[optIdx]}</span><span class="opt-text">${renderMathText(opt)}</span></div>`;
                }).join('')}
              </div>
              <div class="sol-box">
                ${q.hasDualSolution ? `
                  <div class="sol-tabs">
                    <button type="button" class="sol-tab ${solMode === 'shortcut' ? 'active' : ''}" data-rev-sol="${idx}:shortcut">⚡ Shortcut Method</button>
                    <button type="button" class="sol-tab ${solMode === 'detailed' ? 'active' : ''}" data-rev-sol="${idx}:detailed">Detailed Explanation</button>
                  </div>
                  <div class="sol-content ${solMode}">${renderMathText(solMode === 'shortcut' ? (q.shortcut_method || q.explanation) : (q.detailed_explanation || q.explanation))}</div>
                ` : `
                  <div class="sol-content detailed">${renderMathText(q.explanation || q.detailed_explanation || '')}</div>
                `}
              </div>
            </article>
          `;
        }).join('')}
      </section>
    `;

    container.querySelector('#btn-back-hub').addEventListener('click', () => { session = null; renderSetup(); });
    container.querySelector('#btn-scroll-review').addEventListener('click', () => {
      container.querySelector('#review-list').scrollIntoView({ behavior: 'smooth' });
    });
    container.querySelectorAll('[data-review-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        const key = b.dataset.reviewFilter;
        const nextFilter = activeFilter === key ? 'all' : key;
        setFilterAndScroll(nextFilter, false);
      });
    });
    container.querySelectorAll('[data-pill-filter]').forEach((b) => {
      b.addEventListener('click', () => {
        setFilterAndScroll(b.dataset.pillFilter, false);
      });
    });
    container.querySelectorAll('[data-rev-flag]').forEach((b) => {
      b.addEventListener('click', () => {
        const q = session.questions[Number(b.dataset.revFlag)];
        toggleFlagQuestion(state, q.qKey);
        renderSummary();
      });
    });
    container.querySelectorAll('[data-rev-bm]').forEach((b) => {
      b.addEventListener('click', () => {
        const q = session.questions[Number(b.dataset.revBm)];
        toggleBookmarkQuestion(state, q.qKey);
        renderSummary();
      });
    });
    container.querySelectorAll('[data-rev-sol]').forEach((b) => {
      b.addEventListener('click', () => {
        const [i, mode] = b.dataset.revSol.split(':');
        session.solTabs[Number(i)] = mode;
        renderSummary();
      });
    });
  }

  renderSetup();
}
