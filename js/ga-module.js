// General Awareness Module: Roman-script Hinglish Story Capsule + Fact-Lock + Cumulative MCQs

import { toggleBookmark, isBookmarked, saveState } from './data-loader.js';
import { renderQuizSection } from './quiz-engine.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Safely convert **bold** or ==highlight== in story text to <mark> / <strong>
function formatStoryParagraph(text) {
  let out = esc(text);
  out = out.replace(/==(.+?)==/g, '<mark>$1</mark>');
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  return out;
}

export function renderGAModule(container, { dayMeta, dayContent, state, onProgressChange, showToast }) {
  const ga = dayContent.ga;
  const dayNum = dayMeta.day;
  const isRead = !!state.gaRead[String(dayNum)];

  container.innerHTML = `
    <header class="page-header">
      <div class="eyebrow">Day ${dayNum} · General Awareness (${esc(dayMeta.modules.ga.syllabus_ref)})</div>
      <h1 class="page-title">${esc(ga.story_title)}</h1>
      <p class="page-lead">${esc(ga.story_subtitle || dayMeta.modules.ga.backlog_topic)}</p>
      <div class="meta-row">
        <span>Format: Hinglish Story (Roman Script)</span>
        <span>Tracks: Fresh 24h + Backlog</span>
        <span>Recall: ${ga.mcqs.length} Cumulative MCQs</span>
      </div>
    </header>

    <article class="story-article">
      <div class="story-header" style="display:flex;align-items:flex-start;justify-content:space-between;gap:1rem;flex-wrap:wrap;">
        <div>
          <span class="status-tag brass">Story Mode · High Retention</span>
          <p class="story-subtitle" style="margin-top:0.4rem;">Read once like a scene—every highlighted number locks straight into the Fact-Lock Box below.</p>
        </div>
        <button type="button" class="btn btn-sm ${isRead ? 'btn-primary' : ''}" id="btn-mark-ga-read">
          ${isRead ? '✓ Story Completed' : 'Mark Story Read'}
        </button>
      </div>

      <div class="story-body">
        ${ga.story_scenes.map((scene) => `
          <span class="story-scene-label">${esc(scene.label)}</span>
          ${scene.paragraphs.map((p) => `<p>${formatStoryParagraph(p)}</p>`).join('')}
        `).join('')}
      </div>
    </article>

    ${ga.fresh_wire && ga.fresh_wire.length > 0 ? `
      <section class="fresh-feed">
        <h3>Fresh Radar · Latest Regulatory &amp; Macro Updates</h3>
        <div class="fresh-items">
          ${ga.fresh_wire.map((item) => `
            <div class="fresh-item">
              <div class="fresh-item-meta">${esc(item.date)} · ${esc(item.source)}</div>
              <div class="fresh-item-title">${esc(item.title)}</div>
              <p class="fresh-item-why">${esc(item.sebi_angle)}</p>
            </div>
          `).join('')}
        </div>
      </section>
    ` : ''}

    <section class="fact-lock">
      <div class="fact-lock-head">
        <h3>Fact-Lock Box (Exact Exam Precision)</h3>
        <span class="status-tag">${ga.fact_lock.length} facts · Bookmark weak ones</span>
      </div>
      <ul class="fact-list">
        ${ga.fact_lock.map((fact, idx) => {
          const saved = isBookmarked(state, dayNum, fact.text);
          return `
            <li class="fact-item">
              <div>
                <strong style="color:var(--accent);font-family:var(--font-mono);font-size:0.75rem;margin-right:0.4rem;">${esc(fact.tag)}</strong>
                <span>${esc(fact.text)}</span>
              </div>
              <button type="button" class="bookmark-btn ${saved ? 'saved' : ''}" data-fact-idx="${idx}">
                ${saved ? '★ Saved' : '☆ Save'}
              </button>
            </li>
          `;
        }).join('')}
      </ul>
    </section>

    <section style="margin-top:2rem;">
      <div class="eyebrow">Active Recall · Same Day + Cumulative Mix</div>
      <h2 style="font-size:1.55rem;margin-bottom:0.9rem;">GA Story MCQs (${ga.mcqs.length})</h2>
      <div id="ga-quiz-mount"></div>
    </section>
  `;

  const readBtn = container.querySelector('#btn-mark-ga-read');
  readBtn.addEventListener('click', () => {
    const key = String(dayNum);
    state.gaRead[key] = !state.gaRead[key];
    saveState(state);
    readBtn.classList.toggle('btn-primary', state.gaRead[key]);
    readBtn.textContent = state.gaRead[key] ? '✓ Story Completed' : 'Mark Story Read';
    if (showToast) showToast(state.gaRead[key] ? 'GA Story marked complete.' : 'Unmarked GA Story.');
    if (onProgressChange) onProgressChange();
  });

  container.querySelectorAll('[data-fact-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fact = ga.fact_lock[Number(btn.dataset.factIdx)];
      const nowSaved = toggleBookmark(state, { day: dayNum, tag: fact.tag, fact: fact.text });
      btn.classList.toggle('saved', nowSaved);
      btn.textContent = nowSaved ? '★ Saved' : '☆ Save';
      if (showToast) showToast(nowSaved ? 'Fact bookmarked for weekly revision.' : 'Bookmark removed.');
    });
  });

  renderQuizSection(container.querySelector('#ga-quiz-mount'), {
    dayNum,
    section: 'ga',
    title: 'GA MCQs',
    subtitle: 'Test recall directly from today’s story and earlier days.',
    questions: ga.mcqs,
    state,
    onProgressChange,
    hasDualSolution: false,
    hideHeader: true,
  });
}
