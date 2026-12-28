// Home View — Paper 2-grade dashboard: Progress Hero, Quick Resume, 4-Block 45-Day Grid, By Subject & Quiz Accuracy

import { getOverallQuizStats, countWords } from './data-loader.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getDayUnitsDone(dayNum, state) {
  const k = String(dayNum);
  const gaDone = !!state.gaRead[k];
  const draft = state.drafts[k];
  const deDone = !!(draft && (draft.eval || countWords(draft.text) >= 120));

  const qStats = Object.values(state.questionStats || {});
  const qDone = qStats.some((s) => s.subject === 'quant' && s.day === dayNum);
  const rDone = qStats.some((s) => s.subject === 'reasoning' && s.day === dayNum);

  return { gaDone, qDone, rDone, deDone, count: [gaDone, qDone, rDone, deDone].filter(Boolean).length };
}

export function renderHomeView(container, { plan, state, availableDays, totalOfflineMcqs, onSelectDay, onOpenTab, onLaunchSubjectQuiz }) {
  const dayNum = state.currentDay;
  const meta = plan.days.find((d) => d.day === dayNum) || plan.days[0];
  const availSet = new Set(availableDays);

  let totalUnitsDone = 0;
  let fullDaysDone = 0;
  let gaTotal = 0, qTotal = 0, rTotal = 0, deTotal = 0;

  plan.days.forEach((d) => {
    const u = getDayUnitsDone(d.day, state);
    totalUnitsDone += u.count;
    if (u.count === 4) fullDaysDone += 1;
    if (u.gaDone) gaTotal += 1;
    if (u.qDone) qTotal += 1;
    if (u.rDone) rTotal += 1;
    if (u.deDone) deTotal += 1;
  });

  const todayUnits = getDayUnitsDone(dayNum, state);
  const overallPct = Math.round((totalUnitsDone / (plan.days.length * 4)) * 100);
  const qStats = getOverallQuizStats(state);
  const maxAvailDay = Math.max(...availableDays, 1);

  const blocks = [
    { label: 'Block 1: Foundation', range: 'Days 1–12', days: plan.days.filter((d) => d.day >= 1 && d.day <= 12) },
    { label: 'Block 2: Core Mastery', range: 'Days 13–28', days: plan.days.filter((d) => d.day >= 13 && d.day <= 28) },
    { label: 'Block 3: Advanced & Regulatory Depth', range: 'Days 29–39', days: plan.days.filter((d) => d.day >= 29 && d.day <= 39) },
    { label: 'Block 4: Integrated Revision & Exam Drills', range: 'Days 40–45', days: plan.days.filter((d) => d.day >= 40 && d.day <= 45) },
  ];

  container.innerHTML = `
    <section class="section-card hero-card">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;margin-bottom:0.35rem;">
        <span class="pill accent">Day ${dayNum} · ${esc(meta.stage)}</span>
        <span class="pill">${availableDays.length} Day${availableDays.length === 1 ? '' : 's'} Ready Offline</span>
      </div>
      <h1>SEBI Grade A Daily Capsule</h1>
      <p class="hero-sub">Phase I Paper 1 (GA Story + Quant + Reasoning) &amp; Phase II Paper 1 (Descriptive English) · 45-Day Roadmap</p>

      <div class="hero-progress-meta">
        <span>Overall Completion</span>
        <span>${totalUnitsDone} / ${plan.days.length * 4} units (${overallPct}%)</span>
      </div>
      <div class="progress-track"><div class="progress-fill" style="width:${overallPct}%"></div></div>

      <div class="stat-tiles">
        <div class="stat-tile">
          <div class="stat-tile-num">${fullDaysDone}/45</div>
          <div class="stat-tile-label">Full days done</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-num">${todayUnits.count}/4</div>
          <div class="stat-tile-label">Day ${dayNum} units</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-num">${state.bookmarks.length + state.bookmarkedQs.length}</div>
          <div class="stat-tile-label">Bookmarks</div>
        </div>
      </div>
    </section>

    <section class="section-card resume-card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;flex-wrap:wrap;">
        <span class="eyebrow" style="margin:0;">Start Today · ${esc(meta.date)} (${esc(meta.weekday)})</span>
        <span class="pill brass">${esc(meta.modules.descriptive_english.task_type.toUpperCase())} DAY</span>
      </div>
      <h2>${esc(meta.modules.ga.backlog_topic)}</h2>
      <div class="resume-meta">
        Quant: ${esc(meta.modules.quant.topic)} · Reasoning: ${esc(meta.modules.reasoning.topic)}
      </div>
      <div class="resume-actions">
        <button type="button" class="btn btn-primary" id="btn-home-open-ga">Open Day ${dayNum} GA Story →</button>
        <button type="button" class="btn" id="btn-home-open-quiz">Open Quiz &amp; Mock</button>
        <button type="button" class="btn btn-ghost" id="btn-home-open-desc">Write ${esc(meta.modules.descriptive_english.task_type.toUpperCase())}</button>
      </div>
    </section>

    <section class="section-card">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.4rem;">
        <div>
          <h2 style="font-size:1.25rem;margin:0;">45-Day Plan</h2>
          <p style="font-size:0.82rem;color:var(--muted);margin:0.15rem 0 0;">Emerald dot marks days with offline capsules &amp; MCQs ready (Days 1–${maxAvailDay}).</p>
        </div>
        <span class="pill">${plan.metadata.start_date.slice(5)} → ${plan.metadata.end_date.slice(5)}</span>
      </div>

      <div class="blocks-wrap">
        ${blocks.map((b) => `
          <div>
            <div class="block-head">
              <span>${esc(b.label)}</span>
              <span>${esc(b.range)}</span>
            </div>
            <div class="day-grid">
              ${b.days.map((d) => {
                const cls = ['day-cell'];
                if (d.day === dayNum) cls.push('is-current');
                if (availSet.has(d.day)) cls.push('has-content');
                return `<button type="button" class="${cls.join(' ')}" data-day="${d.day}" title="Day ${d.day} (${d.date} ${d.weekday}) — ${esc(d.theme)}">${d.day}</button>`;
              }).join('')}
            </div>
          </div>
        `).join('')}
      </div>
    </section>

    <section class="section-card">
      <h2 style="font-size:1.25rem;margin:0;">By Subject (45 Days Each)</h2>
      <div class="subject-grid-2x2">
        <button type="button" class="subject-mini" data-go-tab="ga">
          <div class="subject-mini-top"><span>General Awareness</span><span class="pill accent">${gaTotal}/45</span></div>
          <div class="subject-mini-meta">Hinglish Story + Fact-Lock · ~25m/day</div>
        </button>
        <button type="button" class="subject-mini" data-quick-quiz="quant">
          <div class="subject-mini-top"><span>Quantitative Aptitude</span><span class="pill">${qTotal}/45</span></div>
          <div class="subject-mini-meta">15 Qs/day · Shortcut + Detailed · ~30m/day</div>
        </button>
        <button type="button" class="subject-mini" data-quick-quiz="reasoning">
          <div class="subject-mini-top"><span>Reasoning Ability</span><span class="pill">${rTotal}/45</span></div>
          <div class="subject-mini-meta">15 Qs/day · Shortcut + Detailed · ~30m/day</div>
        </button>
        <button type="button" class="subject-mini" data-go-tab="descriptive">
          <div class="subject-mini-top"><span>Descriptive English</span><span class="pill brass">${deTotal}/45</span></div>
          <div class="subject-mini-meta">20 Essays · 13 Précis · 12 RCs · ~40m/day</div>
        </button>
      </div>
    </section>

    <section class="section-card">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:0.75rem;flex-wrap:wrap;margin-bottom:0.25rem;">
        <h2 style="font-size:1.25rem;margin:0;">Quiz Accuracy &amp; Weak Topics</h2>
        <button type="button" class="btn btn-sm btn-primary" id="btn-home-quiz-cta">Open Quiz</button>
      </div>
      <div class="stat-tiles">
        <div class="stat-tile">
          <div class="stat-tile-num">${qStats.accuracy === null ? '—' : `${qStats.accuracy}%`}</div>
          <div class="stat-tile-label">Overall accuracy</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-num">${qStats.attempts}</div>
          <div class="stat-tile-label">Attempts saved</div>
        </div>
        <div class="stat-tile">
          <div class="stat-tile-num">${qStats.missedQueue}</div>
          <div class="stat-tile-label">Missed queue</div>
        </div>
      </div>
      <div class="pool-box" style="margin-bottom:0;">
        <strong>${totalOfflineMcqs} offline 5-option MCQs ready across Days ${availableDays.join(', ')}</strong>
        <span>Practice (Instant Explain) · Exam Timed (+1 / −0.25) · Phase 1 Paper 1 Mock Simulator (25 GA + 25 Q + 25 R)</span>
      </div>
    </section>
  `;

  container.querySelector('#btn-home-open-ga').addEventListener('click', () => onOpenTab('ga'));
  container.querySelector('#btn-home-open-quiz').addEventListener('click', () => onOpenTab('quiz'));
  container.querySelector('#btn-home-open-desc').addEventListener('click', () => onOpenTab('descriptive'));
  container.querySelector('#btn-home-quiz-cta').addEventListener('click', () => onOpenTab('quiz'));

  container.querySelectorAll('[data-day]').forEach((btn) => {
    btn.addEventListener('click', () => onSelectDay(Number(btn.dataset.day)));
  });

  container.querySelectorAll('[data-go-tab]').forEach((btn) => {
    btn.addEventListener('click', () => onOpenTab(btn.dataset.goTab));
  });

  container.querySelectorAll('[data-quick-quiz]').forEach((btn) => {
    btn.addEventListener('click', () => onLaunchSubjectQuiz(btn.dataset.quickQuiz));
  });
}
