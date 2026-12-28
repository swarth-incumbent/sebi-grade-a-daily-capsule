// Data loading & localStorage state persistence (₹0 backend-free architecture)

const STORAGE_KEY = 'sebi_master_state_v1';
const SETTINGS_KEY = 'sebi_master_settings_v1';

export function defaultState() {
  return {
    currentDay: 1,
    answers: {},      // { "1": { quant: { "q1": 2 }, reasoning: {...}, ga: {...} } }
    bookmarks: [],    // [ { day, fact, source } ]
    drafts: {},       // { "1": { text: "", eval: null, updatedAt: "" } }
    gaRead: {},       // { "1": true }
    completedDays: {},
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return { ...defaultState(), ...JSON.parse(raw) };
  } catch {
    return defaultState();
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not save state:', err);
  }
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return {
      geminiApiKey: '',
      geminiModel: 'gemini-2.5-flash',
      theme: 'light',
      ...(raw ? JSON.parse(raw) : {}),
    };
  } catch {
    return { geminiApiKey: '', geminiModel: 'gemini-2.5-flash', theme: 'light' };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn('Could not save settings:', err);
  }
}

export async function fetchPlan() {
  const res = await fetch('./plan_45d_p1_desc.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error('Failed to load plan_45d_p1_desc.json');
  return res.json();
}

export async function fetchDayContent(dayNum) {
  const padded = String(dayNum).padStart(2, '0');
  try {
    const res = await fetch(`./data/days/day-${padded}.json`, { cache: 'no-cache' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function getDayAnswers(state, dayNum, section) {
  const d = String(dayNum);
  return (state.answers[d] && state.answers[d][section]) || {};
}

export function setDayAnswer(state, dayNum, section, questionId, optionIndex) {
  const d = String(dayNum);
  if (!state.answers[d]) state.answers[d] = {};
  if (!state.answers[d][section]) state.answers[d][section] = {};
  state.answers[d][section][questionId] = optionIndex;
  saveState(state);
}

export function clearDaySectionAnswers(state, dayNum, section) {
  const d = String(dayNum);
  if (state.answers[d] && state.answers[d][section]) {
    delete state.answers[d][section];
    saveState(state);
  }
}

export function toggleBookmark(state, item) {
  const key = `${item.day}::${item.fact}`;
  const idx = state.bookmarks.findIndex((b) => `${b.day}::${b.fact}` === key);
  let saved = false;
  if (idx >= 0) {
    state.bookmarks.splice(idx, 1);
  } else {
    state.bookmarks.unshift({ ...item, savedAt: new Date().toISOString() });
    saved = true;
  }
  saveState(state);
  return saved;
}

export function isBookmarked(state, day, fact) {
  return state.bookmarks.some((b) => b.day === day && b.fact === fact);
}

export function getSectionScore(questions, answerMap) {
  let correct = 0;
  let wrong = 0;
  questions.forEach((q) => {
    const chosen = answerMap[q.id];
    if (chosen === undefined || chosen === null) return;
    if (chosen === q.correct_index) correct += 1;
    else wrong += 1;
  });
  const attempted = correct + wrong;
  // Official SEBI Phase I negative marking: -1/4 per wrong answer
  const sebiScore = Math.max(0, +(correct - wrong * 0.25).toFixed(2));
  return { total: questions.length, attempted, correct, wrong, sebiScore };
}

export function countWords(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}
