// Shared Cumulative Quiz Engine (Quant, Reasoning & GA MCQs)
// Supports Dual Methodology toggle: Shortcut Method vs Detailed Explanation

import {
  getDayAnswers,
  setDayAnswer,
  clearDaySectionAnswers,
  getSectionScore,
} from './data-loader.js';

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderQuizSection(container, {
  dayNum,
  section,
  title,
  subtitle,
  questions,
  state,
  onProgressChange,
  hasDualSolution = true,
  hideHeader = false,
}) {
  let activeFilter = 'all';
  const solutionMode = {}; // { [qId]: 'shortcut' | 'detailed' }

  function draw() {
    const answerMap = getDayAnswers(state, dayNum, section);
    const stats = getSectionScore(questions, answerMap);

    const filtered = questions.filter((q) => {
      if (activeFilter === 'new') return q.origin !== 'revision';
      if (activeFilter === 'rev') return q.origin === 'revision';
      if (activeFilter === 'wrong') {
        const chosen = answerMap[q.id];
        return chosen !== undefined && chosen !== q.correct_index;
      }
      return true;
    });

    const hasRev = questions.some((q) => q.origin === 'revision');

    container.innerHTML = `
      ${hideHeader ? '' : `
        <header class="page-header">
          <div class="eyebrow">Day ${dayNum} · ${section === 'quant' ? 'Quantitative Aptitude' : section === 'reasoning' ? 'Reasoning Ability' : 'General Awareness'}</div>
          <h1 class="page-title">${esc(title)}</h1>
          <p class="page-lead">${esc(subtitle)}</p>
          <div class="meta-row">
            <span>Mode: Learn by Attempting (No Pre-Reading Lesson)</span>
            <span>Marking: +1 / −0.25</span>
            ${hasDualSolution ? '<span>Solutions: Shortcut + Detailed</span>' : ''}
          </div>
        </header>
      `}

      <div class="quiz-toolbar">
        <div class="quiz-stats">
          <span>Attempted: <strong>${stats.attempted}/${stats.total}</strong></span>
          <span class="ok">Correct: <strong>${stats.correct}</strong></span>
          <span class="bad">Wrong: <strong>${stats.wrong}</strong></span>
          <span>SEBI Score: <strong>${stats.sebiScore}/${stats.total}</strong></span>
        </div>
        <div class="quiz-filters">
          <button type="button" class="btn btn-sm ${activeFilter === 'all' ? 'btn-primary' : ''}" data-filter="all">All (${questions.length})</button>
          ${hasRev ? `
            <button type="button" class="btn btn-sm ${activeFilter === 'new' ? 'btn-primary' : ''}" data-filter="new">New Today</button>
            <button type="button" class="btn btn-sm ${activeFilter === 'rev' ? 'btn-primary' : ''}" data-filter="rev">Cumulative Rev</button>
          ` : ''}
          <button type="button" class="btn btn-sm ${activeFilter === 'wrong' ? 'btn-primary' : ''}" data-filter="wrong">Wrong (${stats.wrong})</button>
          ${stats.attempted > 0 ? `<button type="button" class="btn btn-sm btn-ghost" data-action="reset">Reset Quiz</button>` : ''}
        </div>
      </div>

      <div class="q-navigator" aria-label="Jump to question">
        ${questions.map((q, idx) => {
          const chosen = answerMap[q.id];
          let cls = 'q-dot';
          if (chosen !== undefined) cls += chosen === q.correct_index ? ' correct' : ' wrong';
          return `<button type="button" class="${cls}" data-jump="${esc(q.id)}" title="Question ${idx + 1}">${idx + 1}</button>`;
        }).join('')}
      </div>

      <div class="question-list">
        ${filtered.length === 0 ? `<div class="card"><p style="margin:0;color:var(--muted);">No questions match this filter right now.</p></div>` : ''}
        ${filtered.map((q) => {
          const qIdx = questions.indexOf(q) + 1;
          const chosen = answerMap[q.id];
          const answered = chosen !== undefined;
          const isCorrect = answered && chosen === q.correct_index;
          const mode = solutionMode[q.id] || 'shortcut';

          return `
            <article class="question-card" id="q-${esc(section)}-${esc(q.id)}">
              <div class="q-head">
                <span class="q-num">Q${qIdx} · ${esc(q.syllabus_ref || section.toUpperCase())}</span>
                <div class="q-tags">
                  <span class="status-tag ${q.origin === 'revision' ? 'brass' : ''}">${q.origin === 'revision' ? `Rev · Day ${q.source_day || '?'}` : 'New Today'}</span>
                  ${q.difficulty ? `<span class="status-tag">${esc(q.difficulty)}</span>` : ''}
                </div>
              </div>

              <div class="q-stem">${esc(q.question)}</div>

              <div class="options-grid">
                ${q.options.map((opt, optIdx) => {
                  let cls = 'opt-btn';
                  if (answered) {
                    if (optIdx === q.correct_index) cls += ' is-correct';
                    else if (optIdx === chosen && !isCorrect) cls += ' is-wrong';
                  }
                  return `
                    <button
                      type="button"
                      class="${cls}"
                      data-qid="${esc(q.id)}"
                      data-opt="${optIdx}"
                      ${answered ? 'disabled' : ''}
                    >
                      <span class="opt-letter">${LETTERS[optIdx] || optIdx + 1}</span>
                      <span>${esc(opt)}</span>
                    </button>
                  `;
                }).join('')}
              </div>

              ${answered ? `
                <div class="solution-box">
                  <div class="sol-verdict ${isCorrect ? 'ok' : 'bad'}">
                    ${isCorrect ? '✓ Correct (+1.00)' : `✕ Incorrect (−0.25) · Correct Answer: ${LETTERS[q.correct_index]}`}
                  </div>
                  ${hasDualSolution ? `
                    <div class="solution-tabs" role="tablist">
                      <button type="button" class="sol-tab ${mode === 'shortcut' ? 'active' : ''}" data-sol-qid="${esc(q.id)}" data-sol-mode="shortcut">⚡ Shortcut Method</button>
                      <button type="button" class="sol-tab ${mode === 'detailed' ? 'active' : ''}" data-sol-qid="${esc(q.id)}" data-sol-mode="detailed">Detailed Explanation</button>
                    </div>
                    <div class="sol-panel ${mode}">
                      ${esc(mode === 'shortcut' ? (q.shortcut_method || q.explanation || '') : (q.detailed_explanation || q.explanation || ''))}
                    </div>
                  ` : `
                    <div class="sol-panel detailed">${esc(q.explanation || q.detailed_explanation || '')}</div>
                  `}
                </div>
              ` : ''}
            </article>
          `;
        }).join('')}
      </div>
    `;

    // Bind option clicks
    container.querySelectorAll('.opt-btn:not(:disabled)').forEach((btn) => {
      btn.addEventListener('click', () => {
        const qid = btn.dataset.qid;
        const opt = Number(btn.dataset.opt);
        setDayAnswer(state, dayNum, section, qid, opt);
        if (onProgressChange) onProgressChange();
        draw();
      });
    });

    // Bind dual-solution tabs
    container.querySelectorAll('.sol-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        solutionMode[tab.dataset.solQid] = tab.dataset.solMode;
        draw();
      });
    });

    // Bind filters
    container.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeFilter = btn.dataset.filter;
        draw();
      });
    });

    // Bind reset
    const resetBtn = container.querySelector('[data-action="reset"]');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        clearDaySectionAnswers(state, dayNum, section);
        activeFilter = 'all';
        if (onProgressChange) onProgressChange();
        draw();
      });
    }

    // Bind jump dots
    container.querySelectorAll('[data-jump]').forEach((dot) => {
      dot.addEventListener('click', () => {
        activeFilter = 'all';
        draw();
        const el = document.getElementById(`q-${section}-${dot.dataset.jump}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  draw();
}
