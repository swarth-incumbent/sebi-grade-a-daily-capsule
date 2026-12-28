// Searchable Master Syllabus Accordion (loads syllabus_p1_desc.md offline)

import { fetchSyllabusMarkdown } from './data-loader.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineMd(text) {
  let out = esc(text);
  out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
  out = out.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*(.+?)\*/g, '<em>$1</em>');
  return out;
}

function renderMarkdownBlock(lines) {
  const html = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line || line === '---') { i += 1; continue; }

    // Markdown table
    if (line.startsWith('|') && i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) {
      const headers = line.split('|').slice(1, -1).map((c) => c.trim());
      i += 2; // skip separator
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(lines[i].trim().split('|').slice(1, -1).map((c) => c.trim()));
        i += 1;
      }
      html.push(`<table class="md-table"><thead><tr>${headers.map((h) => `<th>${inlineMd(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${inlineMd(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }

    if (line.startsWith('### ')) {
      html.push(`<h3 style="font-size:1.05rem;margin:1rem 0 0.35rem;">${inlineMd(line.slice(4))}</h3>`);
      i += 1; continue;
    }
    if (line.startsWith('#### ')) {
      html.push(`<h4 style="font-size:0.95rem;margin:0.8rem 0 0.3rem;">${inlineMd(line.slice(5))}</h4>`);
      i += 1; continue;
    }
    if (line.startsWith('> ')) {
      html.push(`<div class="coaching-note" style="margin:0.65rem 0;">${inlineMd(line.slice(2))}</div>`);
      i += 1; continue;
    }
    if (line.startsWith('* ') || line.startsWith('- ')) {
      const items = [];
      while (i < lines.length && (lines[i].trim().startsWith('* ') || lines[i].trim().startsWith('- '))) {
        items.push(lines[i].trim().slice(2));
        i += 1;
      }
      html.push(`<ul style="margin:0.4rem 0 0.85rem;padding-left:1.2rem;">${items.map((it) => `<li style="margin-bottom:0.25rem;">${inlineMd(it)}</li>`).join('')}</ul>`);
      continue;
    }
    html.push(`<p>${inlineMd(line)}</p>`);
    i += 1;
  }
  return html.join('');
}

function parseSections(md) {
  const sections = [];
  const rawLines = md.split(/\r?\n/);
  let current = { title: 'Overview & Verification', lines: [] };
  rawLines.forEach((line) => {
    if (line.startsWith('## ')) {
      if (current.lines.length > 0) sections.push(current);
      current = { title: line.slice(3).trim(), lines: [] };
    } else if (!line.startsWith('# ')) {
      current.lines.push(line);
    }
  });
  if (current.lines.length > 0) sections.push(current);
  return sections;
}

export async function renderSyllabusModule(container) {
  container.innerHTML = `<div class="loading-state">Loading Master Syllabus…</div>`;
  let md = '';
  try {
    md = await fetchSyllabusMarkdown();
  } catch (err) {
    container.innerHTML = `<div class="section-card"><p style="color:var(--redpen);">Failed to load syllabus: ${esc(err.message)}</p></div>`;
    return;
  }

  const sections = parseSections(md);
  let query = '';

  function draw() {
    const q = query.trim().toLowerCase();
    const visible = q
      ? sections.filter((s) => s.title.toLowerCase().includes(q) || s.lines.join(' ').toLowerCase().includes(q))
      : sections;

    container.innerHTML = `
      <section class="section-card">
        <div class="eyebrow">Offline Master Reference · syllabus_p1_desc.md</div>
        <h1 style="font-size:1.7rem;margin-bottom:0.25rem;">Master Syllabus</h1>
        <p style="font-size:0.88rem;color:var(--muted);margin-bottom:0.85rem;">Verified Dec 28, 2026 · Phase I Paper 1 (Quant, Reasoning, GA) &amp; Phase II Paper 1 (Descriptive English).</p>

        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
          <input type="search" class="form-input" id="syl-search" placeholder="Filter topics, sections, codes (e.g., QA-U3, SME IPO, Précis)…" value="${esc(query)}" style="flex:1;min-width:200px;" />
          <button type="button" class="btn btn-sm" id="btn-syl-expand">Expand all</button>
          <button type="button" class="btn btn-sm" id="btn-syl-collapse">Collapse all</button>
        </div>
      </section>

      <div id="syl-list">
        ${visible.length === 0 ? `<div class="section-card"><p style="margin:0;color:var(--muted);">No syllabus section matches "${esc(query)}".</p></div>` : ''}
        ${visible.map((s, idx) => `
          <details class="acc-section" ${idx === 0 || q ? 'open' : ''}>
            <summary>${esc(s.title)}</summary>
            <div class="acc-body">${renderMarkdownBlock(s.lines)}</div>
          </details>
        `).join('')}
      </div>
    `;

    const input = container.querySelector('#syl-search');
    input.addEventListener('input', () => {
      query = input.value;
      const pos = input.selectionStart;
      draw();
      const refreshed = container.querySelector('#syl-search');
      if (refreshed) {
        refreshed.focus();
        refreshed.setSelectionRange(pos, pos);
      }
    });

    container.querySelector('#btn-syl-expand').addEventListener('click', () => {
      container.querySelectorAll('.acc-section').forEach((d) => { d.open = true; });
    });
    container.querySelector('#btn-syl-collapse').addEventListener('click', () => {
      container.querySelectorAll('.acc-section').forEach((d) => { d.open = false; });
    });
  }

  draw();
}
