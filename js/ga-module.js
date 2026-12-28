// General Awareness Story Capsule — Separated cleanly from the Quiz Hub
// Full-width stacked Fact-Lock cards: Tag + Favourite button on top row, full-width text below!

import { toggleBookmark, isBookmarked, saveState } from './data-loader.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatStoryParagraph(text) {
  let out = esc(text);
  out = out.replace(/==(.+?)==/g, '<mark>$1</mark>');
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  return out;
}

export function renderGAModule(container, { dayMeta, dayContent, state, onProgressChange, onOpenGAQuiz, showToast }) {
  const ga = dayContent.ga;
  const dayNum = dayMeta.day;
  const isRead = !!state.gaRead[String(dayNum)];

  container.innerHTML = `
    <section class="section-card">
      <div style="display:flex;flex-wrap:wrap;gap:0.4rem;margin-bottom:0.6rem;">
        <span class="pill accent">Day ${dayNum} · ${esc(dayMeta.modules.ga.syllabus_ref)}</span>
        <span class="pill brass">Hinglish Story (Roman Script)</span>
        <span class="pill">~${dayMeta.modules.ga.estimated_minutes} min</span>
      </div>
      <h1 style="font-size:clamp(1.45rem,2.8vw,2rem);margin-bottom:0.35rem;">${esc(ga.story_title)}</h1>
      <p style="color:var(--muted);font-size:0.92rem;margin-bottom:0.95rem;">${esc(ga.story_subtitle || dayMeta.modules.ga.backlog_topic)}</p>

      <div style="display:flex;flex-wrap:wrap;gap:0.55rem;">
        <button type="button" class="btn btn-sm ${isRead ? 'btn-primary' : ''}" id="btn-mark-ga-read">
          ${isRead ? '✓ Story Completed' : 'Mark Story Complete'}
        </button>
        <button type="button" class="btn btn-sm btn-primary" id="btn-launch-ga-quiz">
          Quiz: GA (Days 1–${dayNum}) →
        </button>
      </div>
    </section>

    <article class="story-article">
      <div class="eyebrow">Story Mode · High Retention Narrative</div>
      <div class="story-body">
        ${ga.story_scenes.map((scene) => `
          <span class="story-scene-label">${esc(scene.label)}</span>
          ${scene.paragraphs.map((p) => `<p>${formatStoryParagraph(p)}</p>`).join('')}
        `).join('')}
      </div>
    </article>

    ${ga.fresh_wire && ga.fresh_wire.length > 0 ? `
      <section class="section-card">
        <div class="eyebrow">Recent Updates</div>
        <h2 style="font-size:1.25rem;margin-bottom:0.2rem;">Latest News &amp; Exam Traps</h2>
        <div class="fresh-items">
          ${ga.fresh_wire.map((item) => {
            const tag = item.tag || '';
            const pillCls = tag.toLowerCase().includes('trap') ? 'redpen' : 'brass';
            return `
            <div class="fresh-item">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.35rem;">
                <span class="fresh-item-meta" style="margin:0;">${esc(item.date)}${item.source ? ` · ${esc(item.source)}` : ''}</span>
                ${tag ? `<span class="pill ${pillCls}">${esc(tag)}</span>` : ''}
              </div>
              <div style="font-weight:700;margin-bottom:0.3rem;">${esc(item.title)}</div>
              <p style="color:var(--ink-soft);font-size:0.83rem;line-height:1.48;margin:0;">${esc(item.note || item.sebi_angle || '')}</p>
            </div>`;
          }).join('')}
        </div>
      </section>
    ` : ''}

    <section class="section-card">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
        <div>
          <div class="eyebrow">Exact Exam Precision</div>
          <h2 style="font-size:1.25rem;margin:0;">Fact-Lock Box (${ga.fact_lock.length} Key Facts)</h2>
        </div>
        <span class="pill brass">Tap ☆ Save for revision</span>
      </div>

      <div class="fact-lock-list">
        ${ga.fact_lock.map((fact, idx) => {
          const saved = isBookmarked(state, dayNum, fact.text);
          return `
            <div class="fact-tile">
              <div class="fact-tile-head">
                <span class="pill accent">${esc(fact.tag)}</span>
                <button type="button" class="bookmark-btn ${saved ? 'saved' : ''}" data-fact-idx="${idx}">
                  ${saved ? '★ Saved' : '☆ Save'}
                </button>
              </div>
              <p class="fact-tile-text">${esc(fact.text)}</p>
            </div>
          `;
        }).join('')}
      </div>

      <div style="margin-top:1.15rem;display:flex;justify-content:flex-end;">
        <button type="button" class="btn btn-primary" id="btn-bottom-ga-quiz">
          Practice GA MCQs in Quiz Hub →
        </button>
      </div>
    </section>
  `;

  const readBtn = container.querySelector('#btn-mark-ga-read');
  readBtn.addEventListener('click', () => {
    const key = String(dayNum);
    state.gaRead[key] = !state.gaRead[key];
    saveState(state);
    readBtn.classList.toggle('btn-primary', state.gaRead[key]);
    readBtn.textContent = state.gaRead[key] ? '✓ Story Completed' : 'Mark Story Complete';
    if (showToast) showToast(state.gaRead[key] ? 'GA Story marked complete.' : 'Unmarked GA Story.');
    if (onProgressChange) onProgressChange();
  });

  container.querySelector('#btn-launch-ga-quiz').addEventListener('click', () => onOpenGAQuiz(dayNum));
  container.querySelector('#btn-bottom-ga-quiz').addEventListener('click', () => onOpenGAQuiz(dayNum));

  container.querySelectorAll('[data-fact-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const fact = ga.fact_lock[Number(btn.dataset.factIdx)];
      const nowSaved = toggleBookmark(state, { day: dayNum, tag: fact.tag, fact: fact.text });
      btn.classList.toggle('saved', nowSaved);
      btn.textContent = nowSaved ? '★ Saved' : '☆ Save';
      if (showToast) showToast(nowSaved ? 'Fact saved to Bookmarks!' : 'Bookmark removed.');
      if (onProgressChange) onProgressChange();
    });
  });
}
