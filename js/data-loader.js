// Data loading & localStorage state persistence (₹0 backend-free architecture)
// Supports cumulative pool loading, quiz history, missed queue, flags, bookmarks & Merge/Replace import

const STORAGE_KEY = 'sebi_master_state_v2';
const LEGACY_KEY = 'sebi_master_state_v1';
const SETTINGS_KEY = 'sebi_master_settings_v1';

export function defaultState() {
  return {
    currentDay: 1,
    answers: {},         // legacy per-day answers kept for migration
    bookmarks: [],       // GA Fact-Lock bookmarks: [{ day, tag, fact, savedAt }]
    drafts: {},          // Descriptive drafts: { "1": { text, eval, updatedAt } }
    gaRead: {},          // { "1": true }
    completedDays: {},
    // Upgraded Quiz & Simulator persistence
    questionStats: {},   // { [qKey]: { attempts, correct, wrong, lastCorrect, lastSeen, subject, day } }
    flaggedQs: [],       // [qKey]  (qKey = `${subject}::d${day}::${id}`)
    bookmarkedQs: [],    // [qKey]
    quizAttempts: [],    // [{ id, mode, label, subject, cutoffDay, total, correct, wrong, skipped, netScore, pct, accuracy, timeSec, createdAt }]
  };
}

export function makeQKey(subject, day, id) {
  return `${subject}::d${day}::${id}`;
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw);
    return {
      ...defaultState(),
      ...parsed,
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      flaggedQs: Array.isArray(parsed.flaggedQs) ? parsed.flaggedQs : [],
      bookmarkedQs: Array.isArray(parsed.bookmarkedQs) ? parsed.bookmarkedQs : [],
      quizAttempts: Array.isArray(parsed.quizAttempts) ? parsed.quizAttempts : [],
      questionStats: parsed.questionStats && typeof parsed.questionStats === 'object' ? parsed.questionStats : {},
    };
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

export function mergeStates(current, incoming) {
  const merged = defaultState();
  merged.currentDay = incoming.currentDay || current.currentDay || 1;
  merged.gaRead = { ...(current.gaRead || {}), ...(incoming.gaRead || {}) };
  merged.completedDays = { ...(current.completedDays || {}), ...(incoming.completedDays || {}) };
  merged.drafts = { ...(current.drafts || {}), ...(incoming.drafts || {}) };
  merged.answers = { ...(current.answers || {}), ...(incoming.answers || {}) };
  merged.questionStats = { ...(current.questionStats || {}), ...(incoming.questionStats || {}) };

  const bmMap = new Map();
  [...(current.bookmarks || []), ...(incoming.bookmarks || [])].forEach((b) => {
    bmMap.set(`${b.day}::${b.fact}`, b);
  });
  merged.bookmarks = Array.from(bmMap.values());

  merged.flaggedQs = Array.from(new Set([...(current.flaggedQs || []), ...(incoming.flaggedQs || [])]));
  merged.bookmarkedQs = Array.from(new Set([...(current.bookmarkedQs || []), ...(incoming.bookmarkedQs || [])]));

  const attMap = new Map();
  [...(current.quizAttempts || []), ...(incoming.quizAttempts || [])].forEach((a) => {
    if (a && a.id) attMap.set(a.id, a);
  });
  merged.quizAttempts = Array.from(attMap.values())
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
    .slice(0, 60);

  return merged;
}

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return {
      geminiApiKey: '',
      geminiModel: 'gemini-3.8-flash',
      theme: 'light',
      ...(raw ? JSON.parse(raw) : {}),
    };
  } catch {
    return { geminiApiKey: '', geminiModel: 'gemini-3.8-flash', theme: 'light' };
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

export async function fetchDayIndex() {
  try {
    const res = await fetch('./data/index.json', { cache: 'no-cache' });
    if (res.ok) {
      const json = await res.json();
      const avail = Array.isArray(json.available_days) && json.available_days.length > 0
        ? json.available_days.map(Number).sort((a, b) => a - b)
        : [1];
      const ga = Array.isArray(json.ga_days) ? json.ga_days.map(Number).sort((a, b) => a - b) : avail;
      const practice = Array.isArray(json.practice_days) ? json.practice_days.map(Number).sort((a, b) => a - b) : avail;
      return { available_days: avail, ga_days: ga, practice_days: practice };
    }
  } catch { /* fallback below */ }
  return { available_days: [1], ga_days: [1], practice_days: [1] };
}

export async function fetchAvailableDays() {
  const idx = await fetchDayIndex();
  return idx.available_days;
}

const dayCache = new Map();

export async function fetchDayContent(dayNum, force = false) {
  if (!force && dayCache.has(dayNum)) return dayCache.get(dayNum);
  const padded = String(dayNum).padStart(2, '0');
  try {
    const res = await fetch(`./data/days/day-${padded}.json`, { cache: 'no-cache' });
    if (!res.ok) return null;
    const data = await res.json();
    dayCache.set(dayNum, data);
    return data;
  } catch {
    return null;
  }
}

export async function fetchSyllabusMarkdown() {
  const res = await fetch('./syllabus_p1_desc.md', { cache: 'no-cache' });
  if (!res.ok) throw new Error('Failed to load syllabus_p1_desc.md');
  return res.text();
}

// Build a deduplicated cumulative question pool across Days 1..cutoffDay
export async function loadCumulativePool(availableDays, cutoffDay) {
  const targetDays = availableDays.filter((d) => d <= cutoffDay);
  const loaded = await Promise.all(targetDays.map((d) => fetchDayContent(d)));
  const pools = { ga: [], quant: [], reasoning: [] };
  const seenStem = { ga: new Set(), quant: new Set(), reasoning: new Set() };

  loaded.forEach((pack) => {
    if (!pack) return;
    const d = pack.day;

    const addItems = (subject, items, hasDual) => {
      (items || []).forEach((q) => {
        const stemKey = String(q.question || '').trim().toLowerCase().slice(0, 140);
        if (!stemKey || seenStem[subject].has(stemKey)) return;
        seenStem[subject].add(stemKey);
        pools[subject].push({
          ...q,
          subject,
          day: d,
          qKey: makeQKey(subject, d, q.id),
          hasDualSolution: hasDual,
          difficulty: String(q.difficulty || 'moderate').toLowerCase(),
        });
      });
    };

    if (pack.ga && pack.ga.mcqs) addItems('ga', pack.ga.mcqs, false);
    if (pack.quant && pack.quant.questions) addItems('quant', pack.quant.questions, true);
    if (pack.reasoning && pack.reasoning.questions) addItems('reasoning', pack.reasoning.questions, true);
  });

  return pools;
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

export function toggleFlagQuestion(state, qKey) {
  const idx = state.flaggedQs.indexOf(qKey);
  let active = false;
  if (idx >= 0) state.flaggedQs.splice(idx, 1);
  else {
    state.flaggedQs.push(qKey);
    active = true;
  }
  saveState(state);
  return active;
}

export function toggleBookmarkQuestion(state, qKey) {
  const idx = state.bookmarkedQs.indexOf(qKey);
  let active = false;
  if (idx >= 0) state.bookmarkedQs.splice(idx, 1);
  else {
    state.bookmarkedQs.push(qKey);
    active = true;
  }
  saveState(state);
  return active;
}

export function recordQuestionResult(state, q, isCorrect) {
  const prev = state.questionStats[q.qKey] || {
    attempts: 0,
    correct: 0,
    wrong: 0,
    subject: q.subject,
    day: q.day,
  };
  prev.attempts += 1;
  if (isCorrect) prev.correct += 1;
  else prev.wrong += 1;
  prev.lastCorrect = isCorrect;
  prev.lastSeen = new Date().toISOString();
  state.questionStats[q.qKey] = prev;
  saveState(state);
}

export function recordQuizAttempt(state, summary) {
  state.quizAttempts.unshift({
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    ...summary,
  });
  state.quizAttempts = state.quizAttempts.slice(0, 60);
  saveState(state);
}

export function getOverallQuizStats(state, subjectFilter = null) {
  let attempts = 0;
  let correct = 0;
  let missedQueue = 0;
  Object.values(state.questionStats || {}).forEach((st) => {
    if (subjectFilter && st.subject !== subjectFilter) return;
    attempts += st.attempts || 0;
    correct += st.correct || 0;
    if (st.lastCorrect === false) missedQueue += 1;
  });
  const accuracy = attempts > 0 ? Math.round((correct / attempts) * 100) : null;
  return { attempts, correct, missedQueue, accuracy };
}

export function countWords(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}
