// SEBI Grade A Daily Capsule PWA — Main Application Router (v2)
// Tabs: Home · GA Story · Quiz (& Mock Simulator) · Descriptive · Syllabus · Settings

import {
  loadState,
  saveState,
  loadSettings,
  saveSettings,
  fetchPlan,
  fetchAvailableDays,
  fetchDayContent,
  loadCumulativePool,
} from './data-loader.js';
import { renderHomeView } from './home-module.js';
import { renderGAModule } from './ga-module.js';
import { renderQuizHub, stopQuizTimer } from './quiz-hub.js';
import { renderDescriptiveModule, stopDescriptiveTimer } from './descriptive-module.js';
import { renderSyllabusModule } from './syllabus-module.js';
import { renderSettingsTab } from './settings-module.js';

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
const btnMobileSettings = document.getElementById('btn-mobile-settings');
const toastEl = document.getElementById('toast');

let plan = null;
let availableDays = [1];
let totalOfflineMcqs = 0;
let state = loadState();
let settings = loadSettings();
let currentTab = 'home';
let currentDayContent = null;
let pendingQuizConfig = {};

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

function toggleTheme() {
  settings.theme = settings.theme === 'dark' ? 'light' : 'dark';
  saveSettings(settings);
  applyTheme(settings.theme);
}

function getDayMeta(dayNum) {
  return plan.days.find((d) => d.day === dayNum) || plan.days[0];
}

function syncDayControls() {
  daySelect.value = String(state.currentDay);
  btnPrevDay.disabled = state.currentDay <= 1;
  btnNextDay.disabled = state.currentDay >= plan.days.length;
}

function syncNavActive(tab) {
  document.querySelectorAll('.nav-pill, .bottom-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });
}

function setActiveTab(tab, quizConfig = null) {
  currentTab = tab;
  if (quizConfig) pendingQuizConfig = quizConfig;
  stopDescriptiveTimer();
  stopQuizTimer();
  syncNavActive(tab);
  renderCurrentView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderMissingDayNotice(label, dayMeta, isGa = false) {
  const padded = String(dayMeta.day).padStart(2, '0');
  const latestAvail = Math.max(...availableDays, 1);
  return `
    <section class="section-card" style="text-align:center;padding:2rem 1.35rem;">
      <span class="pill brass">${isGa ? 'Auto-Updates ~04:45–05:45 IST' : 'Ready For Manual Generation'}</span>
      <h2 style="font-size:1.35rem;margin:0.65rem 0 0.45rem;">Day ${dayMeta.day} ${esc(label)} Is Not Ready Yet</h2>
      <p style="max-width:56ch;margin:0 auto 1.15rem;color:var(--ink-soft);font-size:0.9rem;">
        ${isGa
          ? `Fresh daily news for <strong>${esc(dayMeta.date)} (${esc(dayMeta.weekday)})</strong> auto-generates early that morning around <strong>04:45–05:45 IST</strong> (with an automatic backup run if GitHub delays the queue). Your Quant, Reasoning &amp; Descriptive work are kept separate and never overwritten.`
          : `Ask <strong>"Generate next day"</strong> in chat whenever you want verified, exam-level Quant, Reasoning &amp; Descriptive English added to <code>data/days/day-${padded}.json</code>.`
        }
      </p>
      <div style="display:flex;gap:0.5rem;justify-content:center;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" data-jump-day="${latestAvail}">Open Latest Ready Day (Day ${latestAvail})</button>
        <button type="button" class="btn" data-jump-tab="quiz">Practice in Quiz Hub</button>
      </div>
    </section>
  `;
}

function bindMissingNotices() {
  mainEl.querySelectorAll('[data-jump-day]').forEach((b) => {
    b.addEventListener('click', () => loadDay(Number(b.dataset.jumpDay)));
  });
  mainEl.querySelectorAll('[data-jump-tab]').forEach((b) => {
    b.addEventListener('click', () => setActiveTab(b.dataset.jumpTab));
  });
}

async function renderCurrentView() {
  const meta = getDayMeta(state.currentDay);
  syncDayControls();

  if (currentTab === 'home') {
    renderHomeView(mainEl, {
      plan,
      state,
      availableDays,
      totalOfflineMcqs,
      onSelectDay: (d) => loadDay(d),
      onOpenTab: (t) => setActiveTab(t),
      onLaunchSubjectQuiz: (subj) => setActiveTab('quiz', { hubMode: 'drill', subject: subj, cutoffDay: Math.min(state.currentDay, Math.max(...availableDays)) }),
    });
    return;
  }

  if (currentTab === 'quiz') {
    const cfg = pendingQuizConfig;
    pendingQuizConfig = {};
    await renderQuizHub(mainEl, {
      plan,
      availableDays,
      state,
      initialConfig: cfg,
      onProgressChange: () => {},
      showToast,
    });
    return;
  }

  if (currentTab === 'syllabus') {
    await renderSyllabusModule(mainEl);
    return;
  }

  if (currentTab === 'settings') {
    await renderSettingsTab(mainEl, {
      settings,
      state,
      onSettingsChange: (s) => { settings = s; },
      onStateReplace: (st) => {
        state = st;
        loadDay(state.currentDay || 1, 'settings');
      },
      onToggleTheme: toggleTheme,
      showToast,
    });
    return;
  }

  if (currentTab === 'ga') {
    if (!currentDayContent || !currentDayContent.ga) {
      mainEl.innerHTML = renderMissingDayNotice('GA Story', meta, true);
      bindMissingNotices();
      return;
    }
    renderGAModule(mainEl, {
      dayMeta: meta,
      dayContent: currentDayContent,
      state,
      onProgressChange: () => {},
      onOpenGAQuiz: (d) => setActiveTab('quiz', { hubMode: 'drill', subject: 'ga', cutoffDay: d }),
      showToast,
    });
  } else if (currentTab === 'descriptive') {
    if (!currentDayContent || !currentDayContent.descriptive_english) {
      mainEl.innerHTML = renderMissingDayNotice('Descriptive Task', meta, false);
      bindMissingNotices();
      return;
    }
    renderDescriptiveModule(mainEl, {
      dayMeta: meta,
      dayContent: currentDayContent,
      state,
      settings,
      onOpenSettings: () => setActiveTab('settings'),
      onProgressChange: () => {},
      showToast,
    });
  }
}

async function loadDay(dayNum, forceTab = null) {
  const clamped = Math.max(1, Math.min(plan.days.length, dayNum));
  state.currentDay = clamped;
  saveState(state);
  currentDayContent = availableDays.includes(clamped) ? await fetchDayContent(clamped) : null;
  if (forceTab) setActiveTab(forceTab);
  else renderCurrentView();
}

async function init() {
  applyTheme(settings.theme || 'light');

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  try {
    [plan, availableDays] = await Promise.all([fetchPlan(), fetchAvailableDays()]);
    const maxAvail = Math.max(...availableDays, 1);
    const allPools = await loadCumulativePool(availableDays, maxAvail);
    totalOfflineMcqs = allPools.ga.length + allPools.quant.length + allPools.reasoning.length;
  } catch (err) {
    mainEl.innerHTML = `<section class="section-card"><h2>Could not load roadmap</h2><p>${esc(err.message)}</p></section>`;
    return;
  }

  const availSet = new Set(availableDays);
  daySelect.innerHTML = plan.days
    .map((d) => `<option value="${d.day}">Day ${d.day}${availSet.has(d.day) ? ' ★' : ''}</option>`)
    .join('');

  document.querySelectorAll('.nav-pill, .bottom-tab').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.dataset.tab));
  });

  document.getElementById('brand-home').addEventListener('click', () => setActiveTab('home'));
  daySelect.addEventListener('change', () => loadDay(Number(daySelect.value)));
  btnPrevDay.addEventListener('click', () => loadDay(state.currentDay - 1));
  btnNextDay.addEventListener('click', () => loadDay(state.currentDay + 1));
  btnTheme.addEventListener('click', toggleTheme);
  btnMobileSettings.addEventListener('click', () => setActiveTab('settings'));

  await loadDay(state.currentDay || 1, 'home');
}

init();
