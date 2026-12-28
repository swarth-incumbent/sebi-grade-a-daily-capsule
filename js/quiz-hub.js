// Quiz & Phase 1 Paper 1 Exam Simulator Hub (mirrors Paper 2 UX architecture)
// Modes: Subject Drill (Practice Instant Explain | Exam Timed) + Phase 1 Paper 1 Mock Simulator (25 GA + 25 Q + 25 R)

import {
  loadCumulativePool,
  toggleFlagQuestion,
  toggleBookmarkQuestion,
  recordQuestionResult,
  recordQuizAttempt,
  getOverallQuizStats,
} from './data-loader.js';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];
const SUBJ_META = {
  ga: { label: 'General Awareness', short: 'GA' },
  quant: { label: 'Quantitative Aptitude', short: 'Quant' },
  reasoning: { label: 'Reasoning Ability', short: 'Reasoning' },
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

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

let activeTimer = null;
export function stopQuizTimer() {
  if (activeTimer) {
    clearInterval(activeTimer);
    activeTimer = null;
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
  let hubMode = initialConfig.hubMode || 'drill'; // 'drill' | 'mock'
  let subject = initialConfig.subject || 'quant';
  let cutoffDay = Math.min(initialConfig.cutoffDay || state.currentDay || maxAvailDay, maxAvailDay);
  if (!availableDays.some((d) => d <= cutoffDay)) cutoffDay = maxAvailDay;

  let diffFilter = 'all';     // 'all' | 'easy' | 'moderate' | 'hard'
  let qCount = 15;            // 10 | 15 | 20 | 'all'
  let quizMode = 'practice';  // 'practice' | 'exam'
  let smartMix = true;

  let pools = await loadCumulativePool(availableDays, cutoffDay);

  // Active runner state
  let session = null; // null = setup screen; object = active or submitted session

  async function refreshPoolsForCutoff() {
    pools = await loadCumulativePool(availableDays, cutoffDay);
  }

  function filterSubjectPool(subj) {
    return (pools[subj] || []).filter((q) => diffFilter === 'all' || q.difficulty === diffFilter);
  }

  function buildSmartSelection(basePool, desiredCount) {
    const targetN = desiredCount === 'all' ? basePool.length : Math.min(desiredCount, basePool.length);
    if (!smartMix || targetN === basePool.length) {
      return shuffle(basePool).slice(0, targetN);
    }

    const priorityScore = (q) => {
      const st = state.questionStats[q.qKey];
      if (!st) return 0;                // Unattempted first
      if (st.lastCorrect === false) return 1; // Missed next
      return 2;                         // Previously correct last
    };

    const sortPool = (list) => {
      const g0 = shuffle(list.filter((q) => priorityScore(q) === 0));
      const g1 = shuffle(list.filter((q) => priorityScore(q) === 1));
      const g2 = shuffle(list.filter((q) => priorityScore(q) === 2));
      return [...g0, ...g1, ...g2];
    };

    const fromDayX = sortPool(basePool.filter((q) => q.day === cutoffDay));
    const fromEarlier = sortPool(basePool.filter((q) => q.day < cutoffDay));

    const wantDayX = fromEarlier.length > 0 ? Math.round(targetN * 0.6) : targetN;
    const picked = fromDayX.slice(0, wantDayX);
    const neededEarlier = targetN - picked.length;
    picked.push(...fromEarlier.slice(0, neededEarlier));

    if (picked.length < targetN) {
      const used = new Set(picked.map((p) => p.qKey));
      const leftovers = sortPool(basePool.filter((q) => !used.has(q.qKey)));
      picked.push(...leftovers.slice(0, targetN - picked.length));
    }

    return shuffle(picked);
  }

  function startSession({ label, mode, questions, timeSec = 0, isMock = false, cutoffUsed = cutoffDay }) {
    if (!questions.length) {
      if (showToast) showToast('No matching questions available in Days 1–' + cutoffUsed + '.');
      return;
    }
    stopQuizTimer();
    session = {
      label,
      mode,       // 'practice' | 'exam' | 'mock'
      isMock,
      cutoffDay: cutoffUsed,
      questions,
      currentIdx: 0,
      responses: {},  // { [idx]: optionIndex }
      reviewed: {},   // { [idx]: true }
      solTabs: {},    // { [idx]: 'shortcut' | 'detailed' }
      submitted: false,
      timeLimitSec: timeSec,
      secondsLeft: timeSec,
      startedAt: Date.now(),
      finishedElapsedSec: 0,
    };

    if ((mode === 'exam' || mode === 'mock') && timeSec > 0) {
      activeTimer = setInterval(() => {
        if (!session || session.submitted) {
          stopQuizTimer();
          return;
        }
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
      }, 1000);
    }

    renderRunner();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function submitSession() {
    if (!session || session.submitted) return;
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

    session.summary = { total, correct, wrong, skipped, netScore, pct, accuracy, perSubj };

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
    const basePool = filterSubjectPool(subject);
    const dayXCount = basePool.filter((q) => q.day === cutoffDay).length;
    const earlierCount = basePool.filter((q) => q.day < cutoffDay).length;
    const missedInPool = basePool.filter((q) => state.questionStats[q.qKey]?.lastCorrect === false);
    const flaggedInPool = basePool.filter((q) => state.flaggedQs.includes(q.qKey));
    const bmInPool = basePool.filter((q) => state.bookmarkedQs.includes(q.qKey));
    const totalAllSubjects = pools.ga.length + pools.quant.length + pools.reasoning.length;

    // Phase 1 Paper 1 Mock Simulator scaling (25 GA + 25 Q + 25 R = 75 Qs / 45 min)
    const mockGA = Math.min(25, pools.ga.length);
    const mockQ = Math.min(25, pools.quant.length);
    const mockR = Math.min(25, pools.reasoning.length);
    const mockTotal = mockGA + mockQ + mockR;
    const mockMins = Math.max(5, Math.round(mockTotal * 0.6)); // 36 sec/Q = 45 min for 75 Qs

    const overall = getOverallQuizStats(state);

    container.innerHTML = `
      <section class="section-card">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
          <div>
            <h1 style="font-size:1.65rem;margin-bottom:0.2rem;">Quiz &amp; Exam Simulator</h1>
            <p style="font-size:0.86rem;color:var(--muted);margin:0;">Strict cumulative 5-option MCQs (+1 / −0.25) · Never leaks future days.</p>
          </div>
          <span class="pill accent">${totalAllSubjects} MCQs offline</span>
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
              <option value="ga" ${subject === 'ga' ? 'selected' : ''}>General Awareness (${pools.ga.length} MCQs)</option>
              <option value="quant" ${subject === 'quant' ? 'selected' : ''}>Quantitative Aptitude (${pools.quant.length} MCQs · Dual Solutions)</option>
              <option value="reasoning" ${subject === 'reasoning' ? 'selected' : ''}>Reasoning Ability (${pools.reasoning.length} MCQs · Dual Solutions)</option>
            </select>
          </div>

          <div class="form-field">
            <label class="form-label" for="qz-cutoff">Cutoff Day X (Strictly Days 1–X)</label>
            <select id="qz-cutoff" class="form-select">
              ${readyDays.map((d) => `<option value="${d}" ${d === cutoffDay ? 'selected' : ''}>Up to Day ${d} ★ (MCQs ready)</option>`).join('')}
            </select>
          </div>

          <div class="form-field">
            <span class="form-label">Difficulty Filter</span>
            <div class="seg-group">
              ${['all', 'easy', 'moderate', 'hard'].map((df) => `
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
            <input type="checkbox" id="qz-smart-mix" ${smartMix ? 'checked' : ''} />
            <span><strong>Smart Mix:</strong> ~60% from Day ${cutoffDay} &amp; ~40% from Days 1–${Math.max(1, cutoffDay - 1)} (prioritizing unattempted &amp; missed).</span>
          </label>

          <div class="pool-box">
            <strong>${basePool.length} questions available strictly from Days 1–${cutoffDay} (${SUBJ_META[subject].short})</strong>
            <span>Day ${cutoffDay}: ${dayXCount} · Earlier days: ${earlierCount} · Missed queue: ${missedInPool.length} · Flagged: ${flaggedInPool.length} · Bookmarked: ${bmInPool.length}</span>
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

    // Mode tabs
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
      container.querySelector('#qz-smart-mix').addEventListener('change', (e) => {
        smartMix = e.target.checked;
      });

      container.querySelector('#btn-start-drill').addEventListener('click', () => {
        const selected = buildSmartSelection(basePool, qCount);
        const timerSec = quizMode === 'exam' ? Math.max(60, Math.round(selected.length * 36)) : 0;
        startSession({
          label: `${SUBJ_META[subject].label} (Days 1–${cutoffDay})`,
          mode: quizMode,
          questions: selected,
          timeSec: timerSec,
          isMock: false,
          cutoffUsed: cutoffDay,
        });
      });
      container.querySelector('#btn-retry-missed').addEventListener('click', () => {
        startSession({
          label: `${SUBJ_META[subject].short} Missed Queue`,
          mode: 'practice',
          questions: shuffle(missedInPool),
          timeSec: 0,
        });
      });
      container.querySelector('#btn-start-flagged').addEventListener('click', () => {
        startSession({
          label: `${SUBJ_META[subject].short} Flagged`,
          mode: 'practice',
          questions: shuffle(flaggedInPool),
          timeSec: 0,
        });
      });
      container.querySelector('#btn-start-bm').addEventListener('click', () => {
        startSession({
          label: `${SUBJ_META[subject].short} Bookmarked`,
          mode: 'practice',
          questions: shuffle(bmInPool),
          timeSec: 0,
        });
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

    container.innerHTML = `
      <div class="runner-bar">
        <div>
          <h2 class="runner-title">${esc(session.label)}</h2>
          <div class="runner-sub">
            ${isPractice ? 'Practice Mode (Instant Explain)' : session.mode === 'mock' ? 'Phase 1 Mock (+1 / −0.25)' : 'Exam Mode (Timed, +1 / −0.25)'} · Q ${idx + 1} of ${total} · ${answeredCount} answered
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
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
              ${q.syllabus_ref ? `<span class="pill">${esc(q.syllabus_ref)}</span>` : ''}
            </div>
            <div class="q-icon-actions">
              <button type="button" class="icon-btn ${isFlagged ? 'active-flag' : ''}" id="btn-q-flag" title="Flag question" aria-label="Flag question">⚑</button>
              <button type="button" class="icon-btn ${isBM ? 'active-bm' : ''}" id="btn-q-bm" title="Bookmark question" aria-label="Bookmark question">${isBM ? '★' : '☆'}</button>
            </div>
          </div>

          <div class="q-stem">${esc(q.question)}</div>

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
                  <span>${esc(opt)}</span>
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
                <div class="sol-content ${solMode}">${esc(solMode === 'shortcut' ? (q.shortcut_method || q.explanation) : (q.detailed_explanation || q.explanation))}</div>
              ` : `
                <div class="sol-content detailed">${esc(q.explanation || q.detailed_explanation || '')}</div>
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

    container.querySelectorAll('[data-opt]:not(:disabled)').forEach((btn) => {
      btn.addEventListener('click', () => {
        const opt = Number(btn.dataset.opt);
        session.responses[idx] = opt;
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
      if (idx > 0) { session.currentIdx -= 1; renderRunner(); }
    });
    container.querySelector('#btn-next-q').addEventListener('click', () => {
      if (idx < total - 1) { session.currentIdx += 1; renderRunner(); }
      else container.querySelector('.palette-card')?.scrollIntoView({ behavior: 'smooth' });
    });

    const revBtn = container.querySelector('#btn-mark-review');
    if (revBtn) {
      revBtn.addEventListener('click', () => {
        session.reviewed[idx] = !session.reviewed[idx];
        if (session.reviewed[idx] && idx < total - 1) session.currentIdx += 1;
        renderRunner();
      });
    }

    const clrBtn = container.querySelector('#btn-clear-q');
    if (clrBtn) {
      clrBtn.addEventListener('click', () => {
        delete session.responses[idx];
        renderRunner();
      });
    }

    container.querySelectorAll('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        session.currentIdx = Number(btn.dataset.jump);
        renderRunner();
      });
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

    container.innerHTML = `
      <section class="section-card summary-hero">
        <span class="pill ${passed ? 'accent' : 'redpen'}">${passed ? '✓ Above 30% Qualifying Cut-off' : 'Below 30% Cut-off'}</span>
        <div class="eyebrow" style="margin-top:0.75rem;">${esc(session.label)}</div>
        <div class="summary-score">${sm.netScore} / ${sm.total}</div>
        <div class="summary-meta">${sm.pct}% net score · ${sm.accuracy}% accuracy · Time ${fmtClock(session.finishedElapsedSec)} · Marking +1 / −0.25 / 0</div>

        <div class="stat-tiles">
          <div class="stat-tile"><div class="stat-tile-num" style="color:var(--accent);">+${sm.correct}</div><div class="stat-tile-label">Correct</div></div>
          <div class="stat-tile"><div class="stat-tile-num" style="color:var(--redpen);">−${(sm.wrong * 0.25).toFixed(2)}</div><div class="stat-tile-label">${sm.wrong} Wrong</div></div>
          <div class="stat-tile"><div class="stat-tile-num">${sm.skipped}</div><div class="stat-tile-label">Skipped</div></div>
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
        <h2 style="font-size:1.35rem;">Question-by-Question Review</h2>
        ${session.questions.map((q, idx) => {
          const chosen = session.responses[idx];
          const isBM = state.bookmarkedQs.includes(q.qKey);
          const isFl = state.flaggedQs.includes(q.qKey);
          const solMode = session.solTabs[idx] || 'shortcut';
          return `
            <article class="q-card-focus">
              <div class="q-card-top">
                <div class="q-pills">
                  <span class="pill ${chosen === undefined ? '' : chosen === q.correct_index ? 'accent' : 'redpen'}">Q${idx + 1} · ${chosen === undefined ? 'Skipped' : chosen === q.correct_index ? '+1.00' : '−0.25'}</span>
                  <span class="pill">${SUBJ_META[q.subject]?.short}</span>
                  <span class="pill">Day ${q.day}</span>
                </div>
                <div class="q-icon-actions">
                  <button type="button" class="icon-btn ${isFl ? 'active-flag' : ''}" data-rev-flag="${idx}">⚑</button>
                  <button type="button" class="icon-btn ${isBM ? 'active-bm' : ''}" data-rev-bm="${idx}">${isBM ? '★' : '☆'}</button>
                </div>
              </div>
              <div class="q-stem" style="font-size:0.96rem;">${esc(q.question)}</div>
              <div class="options-stack">
                ${q.options.map((opt, optIdx) => {
                  const cls = ['opt-card'];
                  if (optIdx === q.correct_index) cls.push('is-correct');
                  else if (optIdx === chosen && chosen !== q.correct_index) cls.push('is-wrong');
                  return `<div class="${cls.join(' ')}"><span class="opt-badge">${LETTERS[optIdx]}</span><span>${esc(opt)}</span></div>`;
                }).join('')}
              </div>
              <div class="sol-box">
                ${q.hasDualSolution ? `
                  <div class="sol-tabs">
                    <button type="button" class="sol-tab ${solMode === 'shortcut' ? 'active' : ''}" data-rev-sol="${idx}:shortcut">⚡ Shortcut Method</button>
                    <button type="button" class="sol-tab ${solMode === 'detailed' ? 'active' : ''}" data-rev-sol="${idx}:detailed">Detailed Explanation</button>
                  </div>
                  <div class="sol-content ${solMode}">${esc(solMode === 'shortcut' ? (q.shortcut_method || q.explanation) : (q.detailed_explanation || q.explanation))}</div>
                ` : `
                  <div class="sol-content detailed">${esc(q.explanation || q.detailed_explanation || '')}</div>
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
