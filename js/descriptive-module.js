// Phase II Paper 1 — Descriptive English Studio
// Strict 20-Year SEBI Grade A Management Teacher Evaluator via free Google Gemini API

import { countWords, saveState } from './data-loader.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let timerInterval = null;

export function stopDescriptiveTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

async function callGeminiEvaluator({ apiKey, model, taskMeta, descContent, userText }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const wordCount = countWords(userText);

  const systemPrompt = `You are a strict, seasoned SEBI Grade A Phase II Descriptive English & Management examiner with 20 years of teaching and evaluation experience.
Evaluate the student's typed response strictly against SEBI Grade A standards. Coach from first principles — do NOT flatter weak writing. Quote the student's EXACT weak sentences verbatim and rewrite them properly.

Task Type: ${taskMeta.task_type.toUpperCase()} (${taskMeta.marks} marks)
Topic / Prompt: ${descContent.prompt}
Target Word Limit: ${taskMeta.word_limit.min}–${taskMeta.word_limit.max} words (ideal ~${taskMeta.word_limit.target})
Student's Actual Word Count: ${wordCount} words
Today's Coaching Focus: ${taskMeta.coaching_focus}
${descContent.passage ? `\nReference Passage:\n${descContent.passage}\n` : ''}
${descContent.questions ? `\nRC Questions:\n${descContent.questions.map((q, i) => `${i + 1}. ${q}`).join('\n')}\n` : ''}

Student's Submission:
"""
${userText}
"""

Respond ONLY with valid JSON (no markdown fences) matching this exact structure:
{
  "score": <number out of ${taskMeta.marks}>,
  "max_score": ${taskMeta.marks},
  "band": "<e.g., Needs Foundation | Developing | Exam-Ready | Top-1% Standard>",
  "verdict": "<2-3 candid sentences from a 20-year mentor telling the student exactly where they stand>",
  "rubric": [
    { "dimension": "Content & SEBI Relevance", "score": <0-10>, "comment": "<sharp 1-line note>" },
    { "dimension": "Structure & Logical Flow", "score": <0-10>, "comment": "<sharp 1-line note>" },
    { "dimension": "Sentence Framing & Grammar", "score": <0-10>, "comment": "<sharp 1-line note>" },
    { "dimension": "Formal Tone & Vocabulary", "score": <0-10>, "comment": "<sharp 1-line note>" },
    { "dimension": "Word-Limit & Exam Discipline", "score": <0-10>, "comment": "<sharp 1-line note>" }
  ],
  "red_pen_callouts": [
    { "original": "<exact weak phrase/sentence from student>", "better": "<exact improved rewrite>", "why": "<specific grammar/tone/logic reason>" }
  ],
  "next_step_drill": "<1 concrete actionable coaching instruction for tomorrow's practice>",
  "model_answer": "<complete best-fit SEBI Grade A answer written strictly within ${taskMeta.word_limit.min}-${taskMeta.word_limit.max} words>"
}
Include 3 to 6 red_pen_callouts.`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: systemPrompt }] }],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 220)}`);
  }

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
  return JSON.parse(cleaned);
}

function renderEvaluation(evalData, fallbackModelAnswer) {
  const modelText = evalData?.model_answer || fallbackModelAnswer || '';
  return `
    <div class="eval-report" id="eval-report">
      <div class="score-header">
        <div>
          <div class="eyebrow">20-Year SEBI Mentor Evaluation</div>
          <div class="score-big">${esc(evalData.score)} / ${esc(evalData.max_score)}</div>
          <div class="score-sub">Standing: <strong>${esc(evalData.band)}</strong></div>
        </div>
        <span class="status-tag ${evalData.score / evalData.max_score >= 0.7 ? 'done' : 'redpen'}">
          ${evalData.score / evalData.max_score >= 0.7 ? 'Competitive' : 'Needs Red-Pen Work'}
        </span>
      </div>

      <p style="font-size:0.95rem;color:var(--ink);line-height:1.6;margin-bottom:1.15rem;">${esc(evalData.verdict)}</p>

      <div class="rubric-grid">
        ${(evalData.rubric || []).map((r) => `
          <div class="rubric-item">
            <div class="rubric-label">${esc(r.dimension)}</div>
            <div class="rubric-val">${esc(r.score)} / 10</div>
            <div style="font-size:0.75rem;color:var(--muted);margin-top:0.25rem;line-height:1.4;">${esc(r.comment)}</div>
          </div>
        `).join('')}
      </div>

      ${(evalData.red_pen_callouts && evalData.red_pen_callouts.length > 0) ? `
        <h3 style="font-size:1.2rem;margin-bottom:0.4rem;">Red-Pen Sentence Callouts</h3>
        <p style="font-size:0.84rem;color:var(--muted);margin-bottom:0.65rem;">Do not write the crossed-out line. Study the rewrite and reason carefully:</p>
        <div class="redpen-list">
          ${evalData.red_pen_callouts.map((c) => `
            <div class="redpen-card">
              <div class="redpen-wrong">Don't write: "${esc(c.original)}"</div>
              <div class="redpen-right">Write instead: "${esc(c.better)}"</div>
              <div class="redpen-why"><strong>Why:</strong> ${esc(c.why)}</div>
            </div>
          `).join('')}
        </div>
      ` : ''}

      ${evalData.next_step_drill ? `
        <div class="coaching-note" style="margin-bottom:1.35rem;">
          <strong>Mentor's Rule for Next Practice:</strong> ${esc(evalData.next_step_drill)}
        </div>
      ` : ''}

      <h3 style="font-size:1.2rem;margin-bottom:0.5rem;">Best-Fit Model Answer</h3>
      <div class="model-answer">${esc(modelText)}</div>
    </div>
  `;
}

export function renderDescriptiveModule(container, {
  dayMeta,
  dayContent,
  state,
  settings,
  onOpenSettings,
  onProgressChange,
  showToast,
}) {
  stopDescriptiveTimer();
  const dayNum = dayMeta.day;
  const meta = dayMeta.modules.descriptive_english;
  const desc = dayContent.descriptive_english;
  const key = String(dayNum);

  if (!state.drafts[key]) {
    state.drafts[key] = { text: '', eval: null, updatedAt: '' };
  }
  const draft = state.drafts[key];

  let secondsLeft = meta.time_minutes * 60;
  let timerRunning = false;
  let showModelPreview = false;

  const taskLabel = meta.task_type === 'essay'
    ? 'Essay Writing (Mon/Wed/Fri)'
    : meta.task_type === 'precis'
      ? 'Précis Writing (Tue/Thu)'
      : 'Reading Comprehension (Sat/Sun)';

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function renderWordBadge(words) {
    const min = meta.word_limit.min;
    const max = meta.word_limit.max;
    const ok = words >= min && words <= max;
    return `<span class="${words === 0 ? '' : ok ? 'in-range' : 'out-range'}"><strong>${words}</strong> / ${min}–${max} words</span>`;
  }

  container.innerHTML = `
    <header class="page-header">
      <div class="eyebrow">Day ${dayNum} (${esc(dayMeta.weekday)}) · Phase II Paper 1 · ${taskLabel}</div>
      <h1 class="page-title">${esc(desc.prompt)}</h1>
      <p class="page-lead">${esc(meta.marks)} marks · ${esc(meta.time_minutes)} min exam target · No negative marking (1/3rd of Phase II merit).</p>
    </header>

    <div class="desc-split">
      <section class="prompt-sheet">
        <div class="status-tag brass">Coaching Focus · ${esc(meta.coaching_focus)}</div>
        <h2 class="prompt-text">${esc(desc.prompt)}</h2>
        <div class="coaching-note">
          <strong>Day-1 Mentor Blueprint:</strong> ${esc(desc.structure_guide)}
        </div>

        ${desc.passage ? `
          <div class="passage-box">${esc(desc.passage)}</div>
        ` : ''}

        ${desc.questions && desc.questions.length > 0 ? `
          <div style="margin-top:1rem;">
            <strong style="font-size:0.86rem;">Questions to answer (30–55 words each, strictly paraphrased):</strong>
            <ol style="margin:0.45rem 0 0;padding-left:1.3rem;font-size:0.92rem;color:var(--ink-soft);">
              ${desc.questions.map((q) => `<li style="margin-bottom:0.35rem;">${esc(q)}</li>`).join('')}
            </ol>
          </div>
        ` : ''}
      </section>

      <section class="editor-sheet">
        <div class="editor-bar">
          <div class="editor-metrics">
            <span id="word-metric">${renderWordBadge(countWords(draft.text))}</span>
            <span>Timer: <strong id="timer-display">${formatTime(secondsLeft)}</strong></span>
          </div>
          <div style="display:flex;gap:0.4rem;">
            <button type="button" class="btn btn-sm" id="btn-timer-toggle">Start Timer</button>
            <button type="button" class="btn btn-sm btn-ghost" id="btn-timer-reset">Reset</button>
          </div>
        </div>

        <textarea
          id="desc-input"
          class="desc-textarea"
          placeholder="${meta.task_type === 'precis' ? 'Line 1: Write your crisp 4–6 word Title\n\nThen type your 1/3rd summary in your own words...' : meta.task_type === 'rc' ? 'Q1. ...\n\nQ2. ...\n\nQ3. ...' : 'Type your essay directly here—build the exact computer-typing muscle memory you need on exam day...'}"
          spellcheck="true"
        >${esc(draft.text)}</textarea>

        <div class="editor-actions">
          <div style="display:flex;gap:0.5rem;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn btn-primary" id="btn-evaluate">
              Evaluate as SEBI Examiner
            </button>
            <button type="button" class="btn" id="btn-toggle-model">
              ${showModelPreview ? 'Hide Model Answer' : 'View Model Answer'}
            </button>
          </div>
          <span style="font-size:0.75rem;color:var(--muted);font-family:var(--font-mono);" id="save-status">
            ${settings.geminiApiKey ? `Live AI Ready (${esc(settings.geminiModel)})` : 'Add free Gemini API key in ⚙ Settings for live red-pen grading'}
          </span>
        </div>
      </section>

      <div id="eval-mount">
        ${draft.eval ? renderEvaluation(draft.eval, desc.model_answer) : ''}
      </div>

      <div id="model-mount" style="display:none;">
        <div class="eval-report" style="margin-top:0;">
          <div class="eyebrow">Reference Best-Fit Answer (Try Writing First!)</div>
          <h3 style="font-size:1.3rem;margin-bottom:0.65rem;">Model Solution (${countWords(desc.model_answer)} words)</h3>
          <div class="model-answer">${esc(desc.model_answer)}</div>
          ${desc.model_notes && desc.model_notes.length > 0 ? `
            <ul style="margin:0.9rem 0 0;padding-left:1.2rem;font-size:0.86rem;color:var(--ink-soft);">
              ${desc.model_notes.map((n) => `<li style="margin-bottom:0.3rem;">${esc(n)}</li>`).join('')}
            </ul>
          ` : ''}
        </div>
      </div>
    </div>
  `;

  const textarea = container.querySelector('#desc-input');
  const wordMetric = container.querySelector('#word-metric');
  const timerDisplay = container.querySelector('#timer-display');
  const timerBtn = container.querySelector('#btn-timer-toggle');
  const timerReset = container.querySelector('#btn-timer-reset');
  const evalBtn = container.querySelector('#btn-evaluate');
  const evalMount = container.querySelector('#eval-mount');
  const modelBtn = container.querySelector('#btn-toggle-model');
  const modelMount = container.querySelector('#model-mount');

  let saveTimer = null;
  textarea.addEventListener('input', () => {
    const text = textarea.value;
    wordMetric.innerHTML = renderWordBadge(countWords(text));
    draft.text = text;
    draft.updatedAt = new Date().toISOString();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveState(state);
      if (onProgressChange) onProgressChange();
    }, 350);
  });

  timerBtn.addEventListener('click', () => {
    if (timerRunning) {
      stopDescriptiveTimer();
      timerRunning = false;
      timerBtn.textContent = 'Resume Timer';
    } else {
      timerRunning = true;
      timerBtn.textContent = 'Pause Timer';
      timerInterval = setInterval(() => {
        if (secondsLeft <= 0) {
          stopDescriptiveTimer();
          timerRunning = false;
          timerBtn.textContent = 'Time Up';
          if (showToast) showToast('Exam timer finished — stop typing and evaluate!');
          return;
        }
        secondsLeft -= 1;
        timerDisplay.textContent = formatTime(secondsLeft);
      }, 1000);
    }
  });

  timerReset.addEventListener('click', () => {
    stopDescriptiveTimer();
    timerRunning = false;
    secondsLeft = meta.time_minutes * 60;
    timerDisplay.textContent = formatTime(secondsLeft);
    timerBtn.textContent = 'Start Timer';
  });

  modelBtn.addEventListener('click', () => {
    showModelPreview = !showModelPreview;
    modelMount.style.display = showModelPreview ? 'block' : 'none';
    modelBtn.textContent = showModelPreview ? 'Hide Model Answer' : 'View Model Answer';
    if (showModelPreview) modelMount.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  evalBtn.addEventListener('click', async () => {
    const text = textarea.value.trim();
    const wc = countWords(text);
    if (wc < 25) {
      if (showToast) showToast('Write at least 25 words before requesting evaluation.');
      textarea.focus();
      return;
    }

    if (!settings.geminiApiKey) {
      if (showToast) showToast('Add your free Google AI Studio Gemini API key in Settings for live red-pen grading.');
      if (onOpenSettings) onOpenSettings();
      return;
    }

    evalBtn.disabled = true;
    evalBtn.textContent = 'Examiner is grading…';
    evalMount.innerHTML = `<div class="card"><p style="margin:0;color:var(--muted);">Reading your ${wc}-word response line by line with a red pen…</p></div>`;

    try {
      const result = await callGeminiEvaluator({
        apiKey: settings.geminiApiKey,
        model: settings.geminiModel || 'gemini-2.5-flash',
        taskMeta: meta,
        descContent: desc,
        userText: text,
      });
      draft.eval = result;
      saveState(state);
      evalMount.innerHTML = renderEvaluation(result, desc.model_answer);
      evalMount.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (onProgressChange) onProgressChange();
      if (showToast) showToast(`Graded: ${result.score}/${result.max_score} (${result.band})`);
    } catch (err) {
      evalMount.innerHTML = `<div class="card"><p style="margin:0;color:var(--redpen);"><strong>Evaluation failed:</strong> ${esc(err.message)}</p><p style="margin:0.45rem 0 0;font-size:0.84rem;color:var(--muted);">Check your free Gemini API key or switch model in ⚙ Settings.</p></div>`;
    } finally {
      evalBtn.disabled = false;
      evalBtn.textContent = 'Evaluate as SEBI Examiner';
    }
  });
}
