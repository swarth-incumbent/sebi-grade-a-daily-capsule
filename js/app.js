// SEBI Grade A Master Prep PWA — Main Application Router

import {
  loadState,
  saveState,
  loadSettings,
  saveSettings,
  fetchPlan,
  fetchDayContent,
  getDayAnswers,
  getSectionScore,
  countWords,
} from './data-loader.js';
import { renderQuizSection } from './quiz-engine.js';
import { renderGAModule } from './ga-module.js';
import { renderDescriptiveModule, stopDescriptiveTimer } from './descriptive-module.js';
import { renderSettingsModal } from './settings-module.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const mainEl = document.getElementById('main-content');
const daySelect = document.getElementById('day-select');
const btnPrevDay = document.getElementById('btn-prev-day');
const btnNextDay = document.getElementById('btn-next-day');
const btnTheme = document.getElementById('btn-theme-toggle');
const btnSettings = document.getElementById('btn-open-settings');
const btnCloseSettings = document.getElementById('btn-close-settings');
const settingsModal = document.getElementById('settings-modal');
const settingsBody = document.getElementById('settings-body');
const streakText = document.getElementById('streak-text');
const toastEl = document.getElementById('toast');

let plan = null;
let state = loadState();
let settings = loadSettings();
let currentTab = 'today';
let currentDayContent = null;
let roadmapStageFilter = 'All';

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  btnTheme.textContent = theme === 'dark' ? '☀' : '◐';
}

function getDayMeta(dayNum) {
  return plan.days.find((d) => d.day === dayNum) || plan.days[0];
}

function updateTopbarMetrics() {
  const dayNum = state.currentDay;
  daySelect.value = String(dayNum);
  btnPrevDay.disabled = dayNum <= 1;
  btnNextDay.disabled = dayNum >= plan.days.length;

  const meta = getDayMeta(dayNum);
  const doneCount = computeDailyCompletion(dayNum, currentDayContent, state).completed;
  streakText.textContent = `D${dayNum}/45 · ${doneCount}/4`;

  document.getElementById('count-ga').textContent = currentDayContent ? currentDayContent.ga.mcqs.length : meta.modules.ga.mcq_count;
  document.getElementById('count-quant').textContent = currentDayContent ? currentDayContent.quant.questions.length : meta.modules.quant.total_questions;
  document.getElementById('count-reasoning').textContent = currentDayContent ? currentDayContent.reasoning.questions.length : meta.modules.reasoning.total_questions;
}

function computeDailyCompletion(dayNum, dayContent, st) {
  const gaRead = !!st.gaRead[String(dayNum)];
  const gaQs = dayContent ? dayContent.ga.mcqs : [];
  const qQs = dayContent ? dayContent.quant.questions : [];
  const rQs = dayContent ? dayContent.reasoning.questions : [];

  const gaScore = getSectionScore(gaQs, getDayAnswers(st, dayNum, 'ga'));
  const qScore = getSectionScore(qQs, getDayAnswers(st, dayNum, 'quant'));
  const rScore = getSectionScore(rQs, getDayAnswers(st, dayNum, 'reasoning'));

  const draft = st.drafts[String(dayNum)];
  const descDone = !!(draft && (draft.eval || countWords(draft.text) >= 120));
  const gaDone = gaRead || (gaQs.length > 0 && gaScore.attempted >= gaQs.length);
  const qDone = qQs.length > 0 && qScore.attempted >= qQs.length;
  const rDone = rQs.length > 0 && rScore.attempted >= rQs.length;

  const completed = [gaDone, qDone, rDone, descDone].filter(Boolean).length;
  return { gaDone, qDone, rDone, descDone, gaScore, qScore, rScore, completed, pct: (completed / 4) * 100 };
}

function setActiveTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
  stopDescriptiveTimer();
  renderCurrentView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderMissingDayNotice(moduleName, dayMeta) {
  const padded = String(dayMeta.day).padStart(2, '0');
  return `
    <div class="empty-day-banner">
      <h3>Day ${dayMeta.day} ${esc(moduleName)} Is Scheduled for Daily Auto-Generation</h3>
      <p>
        Your 45-day roadmap (<strong>${esc(dayMeta.date)} · ${esc(dayMeta.weekday)}</strong>) is fully planned and ready.
        Once connected to GitHub Actions + your free Gemini API key, <code>data/days/day-${padded}.json</code> is generated automatically every morning at 05:30 IST—or you can run <code>python scripts/daily_generate.py --day ${dayMeta.day}</code> locally.
      </p>
      <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" data-goto-day="1">Go to Seeded Day 1</button>
        <button type="button" class="btn" data-goto-tab="roadmap">View Full 45-Day Plan</button>
      </div>
    </div>
  `;
}

function bindNoticeButtons() {
  mainEl.querySelectorAll('[data-goto-day]').forEach((b) => {
    b.addEventListener('click', () => loadDay(Number(b.dataset.gotoDay), 'today'));
  });
  mainEl.querySelectorAll('[data-goto-tab]').forEach((b) => {
    b.addEventListener('click', () => setActiveTab(b.dataset.gotoTab));
  });
}

function renderTodayView() {
  const meta = getDayMeta(state.currentDay);
  const comp = computeDailyCompletion(meta.day, currentDayContent, state);
  const descMeta = meta.modules.descriptive_english;
  const endDate = new Date(plan.metadata.end_date + 'T00:00:00');
  const todayRef = new Date('2026-12-28T00:00:00');
  const daysLeft = Math.max(0, Math.round((endDate - todayRef) / 86400000));

  mainEl.innerHTML = `
    <header class="page-header">
      <div class="eyebrow">Day ${meta.day} of 45 · ${esc(meta.stage)} · ${esc(meta.date)} (${esc(meta.weekday)})</div>
      <h1 class="page-title">${esc(meta.theme)}</h1>
      <p class="page-lead">${esc(meta.stage_focus)}. Zero fluff—story-first GA, quiz-first Quant &amp; Reasoning with dual solutions, and strict typed Descriptive English.</p>
      <div class="meta-row">
        <span>Target Budget: ~${meta.estimated_minutes} min</span>
        <span>Paper 1 Cutoff: 30%</span>
        <span>Paper 2 Descriptive: 1/3rd Merit</span>
      </div>
    </header>

    <div class="progress-strip">
      <span class="progress-label">Today's Progress: ${comp.completed} / 4</span>
      <div class="progress-bar-track"><div class="progress-bar-fill" style="width:${comp.pct}%"></div></div>
      <span class="status-tag ${currentDayContent ? 'done' : 'brass'}">${currentDayContent ? 'Content Ready' : 'Planned · Pending Cron'}</span>
    </div>

    <div class="module-grid">
      <button type="button" class="module-tile" data-open="ga">
        <div class="module-tile-top">
          <span class="status-tag ${comp.gaDone ? 'done' : 'brass'}">${comp.gaDone ? 'Completed' : 'Hinglish Story'}</span>
          <span style="font-family:var(--font-mono);font-size:0.74rem;color:var(--muted);">~${meta.modules.ga.estimated_minutes} min</span>
        </div>
        <div class="module-tile-title">General Awareness</div>
        <p class="module-tile-topic">${esc(meta.modules.ga.backlog_topic)}</p>
        <div class="module-tile-foot">
          <span>${comp.gaScore.attempted}/${meta.modules.ga.mcq_count} MCQs · Score ${comp.gaScore.sebiScore}</span>
          <span class="module-tile-cta">Open Capsule →</span>
        </div>
      </button>

      <button type="button" class="module-tile" data-open="quant">
        <div class="module-tile-top">
          <span class="status-tag ${comp.qDone ? 'done' : ''}">${comp.qDone ? 'Completed' : `${meta.modules.quant.new_questions} New + ${meta.modules.quant.cumulative_revision_questions} Rev`}</span>
          <span style="font-family:var(--font-mono);font-size:0.74rem;color:var(--muted);">~${meta.modules.quant.estimated_minutes} min</span>
        </div>
        <div class="module-tile-title">Quantitative Aptitude</div>
        <p class="module-tile-topic">${esc(meta.modules.quant.topic)} — Shortcut + Detailed solutions on every question.</p>
        <div class="module-tile-foot">
          <span>${comp.qScore.attempted}/${meta.modules.quant.total_questions} Qs · Score ${comp.qScore.sebiScore}</span>
          <span class="module-tile-cta">Start Quiz →</span>
        </div>
      </button>

      <button type="button" class="module-tile" data-open="reasoning">
        <div class="module-tile-top">
          <span class="status-tag ${comp.rDone ? 'done' : ''}">${comp.rDone ? 'Completed' : `${meta.modules.reasoning.new_questions} New + ${meta.modules.reasoning.cumulative_revision_questions} Rev`}</span>
          <span style="font-family:var(--font-mono);font-size:0.74rem;color:var(--muted);">~${meta.modules.reasoning.estimated_minutes} min</span>
        </div>
        <div class="module-tile-title">Reasoning Ability</div>
        <p class="module-tile-topic">${esc(meta.modules.reasoning.topic)} — Shortcut + Detailed solutions on every question.</p>
        <div class="module-tile-foot">
          <span>${comp.rScore.attempted}/${meta.modules.reasoning.total_questions} Qs · Score ${comp.rScore.sebiScore}</span>
          <span class="module-tile-cta">Start Quiz →</span>
        </div>
      </button>

      <button type="button" class="module-tile" data-open="descriptive">
        <div class="module-tile-top">
          <span class="status-tag ${comp.descDone ? 'done' : 'redpen'}">${comp.descDone ? 'Submitted' : descMeta.task_type.toUpperCase()}</span>
          <span style="font-family:var(--font-mono);font-size:0.74rem;color:var(--muted);">${descMeta.marks}m · ${descMeta.time_minutes} min</span>
        </div>
        <div class="module-tile-title">Descriptive English</div>
        <p class="module-tile-topic">${esc(descMeta.title)}</p>
        <div class="module-tile-foot">
          <span>${esc(descMeta.coaching_focus.split(':')[0])}</span>
          <span class="module-tile-cta">Open Editor →</span>
        </div>
      </button>
    </div>

    ${!currentDayContent ? renderMissingDayNotice('Content Pack', meta) : ''}

    <div class="exam-countdown">
      <div class="stat-item">
        <span class="stat-num">184</span>
        <span class="stat-caption">Total vacancies (125 General)</span>
      </div>
      <div class="stat-item">
        <span class="stat-num">Jan 29</span>
        <span class="stat-caption">Detailed notification due</span>
      </div>
      <div class="stat-item">
        <span class="stat-num">Feb 10</span>
        <span class="stat-caption">Sprint completion (${daysLeft}d span)</span>
      </div>
      <div class="stat-item">
        <span class="stat-num">${state.bookmarks.length}</span>
        <span class="stat-caption">Bookmarked GA facts</span>
      </div>
    </div>
  `;

  mainEl.querySelectorAll('[data-open]').forEach((tile) => {
    tile.addEventListener('click', () => setActiveTab(tile.dataset.open));
  });
  bindNoticeButtons();
}

function renderRoadmapView() {
  const stages = ['All', 'Foundation', 'Core Mastery', 'Advanced & Regulatory Depth', 'Integrated Revision & Exam Drills'];
  const list = roadmapStageFilter === 'All' ? plan.days : plan.days.filter((d) => d.stage === roadmapStageFilter);

  mainEl.innerHTML = `
    <header class="page-header">
      <div class="eyebrow">Master Curriculum · Dec 28, 2026 → Feb 10, 2027</div>
      <h1 class="page-title">45-Day SEBI Grade A Roadmap</h1>
      <p class="page-lead">Synced to <code>syllabus_p1_desc.md</code> and <code>plan_45d_p1_desc.json</code>. Mirroring your Paper 2 PWA blueprint — zero wasted lessons, 20 Essays · 13 Précis · 12 RCs.</p>
    </header>

    <div class="stage-filter">
      ${stages.map((s) => `
        <button type="button" class="btn btn-sm ${roadmapStageFilter === s ? 'btn-primary' : ''}" data-stage="${esc(s)}">${esc(s)}</button>
      `).join('')}
    </div>

    <div class="roadmap-list">
      ${list.map((d) => {
        const isCurrent = d.day === state.currentDay;
        const de = d.modules.descriptive_english.task_type;
        return `
          <button type="button" class="roadmap-row ${isCurrent ? 'is-current' : ''}" data-pick-day="${d.day}">
            <div class="roadmap-day">
              Day ${d.day}
              <span class="roadmap-date">${esc(d.date.slice(5))} · ${esc(d.weekday.slice(0, 3))}</span>
            </div>
            <div class="roadmap-main">
              <strong>${esc(d.modules.quant.topic)} · ${esc(d.modules.reasoning.topic)}</strong>
              <span>GA: ${esc(d.modules.ga.backlog_topic)}</span>
            </div>
            <div>
              <span class="status-tag ${de === 'essay' ? 'brass' : de === 'precis' ? '' : 'done'}">${de.toUpperCase()}</span>
            </div>
            <div class="roadmap-meta">
              Q ${d.modules.quant.new_questions}+${d.modules.quant.cumulative_revision_questions} · R ${d.modules.reasoning.new_questions}+${d.modules.reasoning.cumulative_revision_questions}
            </div>
          </button>
        `;
      }).join('')}
    </div>
  `;

  mainEl.querySelectorAll('[data-stage]').forEach((b) => {
    b.addEventListener('click', () => {
      roadmapStageFilter = b.dataset.stage;
      renderRoadmapView();
    });
  });

  mainEl.querySelectorAll('[data-pick-day]').forEach((row) => {
    row.addEventListener('click', () => loadDay(Number(row.dataset.pickDay), 'today'));
  });
}

function renderCurrentView() {
  const meta = getDayMeta(state.currentDay);
  updateTopbarMetrics();

  if (currentTab === 'today') {
    renderTodayView();
    return;
  }
  if (currentTab === 'roadmap') {
    renderRoadmapView();
    return;
  }

  if (!currentDayContent) {
    mainEl.innerHTML = renderMissingDayNotice(currentTab.toUpperCase(), meta);
    bindNoticeButtons();
    return;
  }

  if (currentTab === 'ga') {
    renderGAModule(mainEl, {
      dayMeta: meta,
      dayContent: currentDayContent,
      state,
      onProgressChange: updateTopbarMetrics,
      showToast,
    });
  } else if (currentTab === 'quant') {
    renderQuizSection(mainEl, {
      dayNum: meta.day,
      section: 'quant',
      title: meta.modules.quant.topic,
      subtitle: `${meta.modules.quant.total_questions} exam-level questions (${meta.modules.quant.new_questions} new + ${meta.modules.quant.cumulative_revision_questions} cumulative revision). Every answer includes Shortcut + Detailed Explanation.`,
      questions: currentDayContent.quant.questions,
      state,
      onProgressChange: updateTopbarMetrics,
      hasDualSolution: true,
    });
  } else if (currentTab === 'reasoning') {
    renderQuizSection(mainEl, {
      dayNum: meta.day,
      section: 'reasoning',
      title: meta.modules.reasoning.topic,
      subtitle: `${meta.modules.reasoning.total_questions} exam-level questions (${meta.modules.reasoning.new_questions} new + ${meta.modules.reasoning.cumulative_revision_questions} cumulative revision). Every answer includes Shortcut + Detailed Explanation.`,
      questions: currentDayContent.reasoning.questions,
      state,
      onProgressChange: updateTopbarMetrics,
      hasDualSolution: true,
    });
  } else if (currentTab === 'descriptive') {
    renderDescriptiveModule(mainEl, {
      dayMeta: meta,
      dayContent: currentDayContent,
      state,
      settings,
      onOpenSettings: openSettings,
      onProgressChange: updateTopbarMetrics,
      showToast,
    });
  }
}

async function loadDay(dayNum, switchTab = null) {
  const clamped = Math.max(1, Math.min(plan.days.length, dayNum));
  state.currentDay = clamped;
  saveState(state);
  currentDayContent = await fetchDayContent(clamped);
  if (switchTab) setActiveTab(switchTab);
  else renderCurrentView();
}

function openSettings() {
  renderSettingsModal(settingsBody, {
    settings,
    state,
    onSettingsChange: (s) => {
      settings = s;
      if (currentTab === 'descriptive') renderCurrentView();
    },
    onStateReplace: (newState) => {
      state = newState;
      loadDay(state.currentDay);
    },
    showToast,
  });
  settingsModal.showModal();
}

async function init() {
  applyTheme(settings.theme || 'light');

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  try {
    plan = await fetchPlan();
  } catch (err) {
    mainEl.innerHTML = `<div class="empty-day-banner"><h3>Could not load 45-day roadmap</h3><p>${esc(err.message)}</p></div>`;
    return;
  }

  daySelect.innerHTML = plan.days
    .map((d) => `<option value="${d.day}">Day ${d.day} (${d.date.slice(5)})</option>`)
    .join('');

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  });

  document.getElementById('brand-home').addEventListener('click', () => setActiveTab('today'));
  document.getElementById('btn-open-progress').addEventListener('click', () => setActiveTab('roadmap'));

  daySelect.addEventListener('change', () => loadDay(Number(daySelect.value)));
  btnPrevDay.addEventListener('click', () => loadDay(state.currentDay - 1));
  btnNextDay.addEventListener('click', () => loadDay(state.currentDay + 1));

  btnTheme.addEventListener('click', () => {
    settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
    saveSettings(settings);
    applyTheme(settings.theme);
  });

  btnSettings.addEventListener('click', openSettings);
  btnCloseSettings.addEventListener('click', () => settingsModal.close());
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) settingsModal.close();
  });

  await loadDay(state.currentDay || 1);
}

init();
