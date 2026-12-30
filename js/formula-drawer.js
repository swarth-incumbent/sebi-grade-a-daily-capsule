// Interactive Offline KaTeX Formula & Logic Quick-Reference Drawer
// Fractions (1/2..1/20), Squares/Cubes/Identities, and Reasoning Golden Rules

import { renderMathText } from './math-render.js';

const raw = String.raw;

const FRACTION_ROWS = [
  [raw`\(\frac{1}{2}\)`, '50%', raw`\(\frac{1}{11}\)`, '9.09%'],
  [raw`\(\frac{1}{3}\)`, '33.33%', raw`\(\frac{1}{12}\)`, '8.33%'],
  [raw`\(\frac{1}{4}\)`, '25%', raw`\(\frac{1}{13}\)`, '7.69%'],
  [raw`\(\frac{1}{5}\)`, '20%', raw`\(\frac{1}{14}\)`, '7.14%'],
  [raw`\(\frac{1}{6}\)`, '16.67%', raw`\(\frac{1}{15}\)`, '6.67%'],
  [raw`\(\frac{1}{7}\)`, '14.28%', raw`\(\frac{1}{16}\)`, '6.25%'],
  [raw`\(\frac{1}{8}\)`, '12.5%', raw`\(\frac{1}{17}\)`, '5.88%'],
  [raw`\(\frac{1}{9}\)`, '11.11%', raw`\(\frac{1}{18}\)`, '5.55%'],
  [raw`\(\frac{1}{10}\)`, '10%', raw`\(\frac{1}{19}\)`, '5.26%'],
  [raw`\(\frac{3}{8}\)`, '37.5%', raw`\(\frac{1}{20}\)`, '5%'],
  [raw`\(\frac{5}{8}\)`, '62.5%', raw`\(\frac{7}{8}\)`, '87.5%'],
];

const IDENTITIES = [
  { name: 'Difference of Squares', tex: raw`\[ a^2 - b^2 = (a + b)(a - b) \]` },
  { name: 'Consecutive Product Trick', tex: raw`\[ (n - 1)(n + 1) + 1 = n^2 \]` },
  { name: 'Sum & Difference of Cubes', tex: raw`\[ \frac{a^3 + b^3}{a^2 - ab + b^2} = a + b \qquad \frac{a^3 - b^3}{a^2 + ab + b^2} = a - b \]` },
  { name: 'Base-Shift Percentage Rule', tex: raw`\[ +\frac{a}{b} \;\Longrightarrow\; -\frac{a}{a + b} \qquad -\frac{a}{b} \;\Longrightarrow\; +\frac{a}{b - a} \]` },
  { name: 'Successive Net Change', tex: raw`\[ \text{Net }\% = a + b + \frac{ab}{100} \]` },
  { name: 'Exponent Laws', tex: raw`\[ a^m \cdot a^n = a^{m+n}, \quad \frac{a^m}{a^n} = a^{m-n}, \quad (a^m)^n = a^{mn} \]` },
];

const LOGIC_RULES = [
  {
    title: 'Inequalities — Priority Order',
    body: 'Same direction: strict (>, <) beats non-strict (≥, ≤), which beats (=). Opposite signs anywhere between two letters break any definite relation.',
  },
  {
    title: 'Inequalities — Either–Or vs Trap',
    body: 'When chain gives A ≥ B: (A > B) + (A = B) is Either–Or. When signs clash between A and B: ALL THREE (>, <, =) are possible, so you need 3 symbols covered (e.g. > and ≤). Missing "=" → Neither!',
  },
  {
    title: 'Syllogisms — Complementary Pairs',
    body: 'Valid Either–Or pairs (same elements, both individually uncertain): (1) Some + No, (2) All + Some not (same order). TRAP: All + No is NEVER Either–Or!',
  },
  {
    title: 'Syllogisms — Golden Limits',
    body: 'Positive-only statements NEVER yield a definite negative conclusion. Two "No" statements linked via a middle term yield ZERO definite link between the outer terms.',
  },
];

let drawerEl = null;
let activeSheet = 'fractions';

function ensureDrawer() {
  if (drawerEl) return drawerEl;
  drawerEl = document.createElement('dialog');
  drawerEl.className = 'formula-modal';
  drawerEl.id = 'formula-drawer';
  drawerEl.setAttribute('aria-labelledby', 'formula-title');
  drawerEl.addEventListener('click', (e) => {
    if (e.target === drawerEl) drawerEl.close();
  });
  document.body.appendChild(drawerEl);
  return drawerEl;
}

function renderSheet() {
  const modal = ensureDrawer();
  let bodyHtml = '';

  if (activeSheet === 'fractions') {
    bodyHtml = `
      <p style="font-size:0.82rem;color:var(--muted);margin-bottom:0.7rem;">High-speed exam conversion table — memorize once, shave 15 seconds off every simplification &amp; DI question.</p>
      <table class="md-table formula-table">
        <thead><tr><th>Fraction</th><th>Percent</th><th>Fraction</th><th>Percent</th></tr></thead>
        <tbody>
          ${FRACTION_ROWS.map((r) => `
            <tr>
              <td>${renderMathText(r[0])}</td><td><strong>${r[1]}</strong></td>
              <td>${renderMathText(r[2])}</td><td><strong>${r[3]}</strong></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  } else if (activeSheet === 'identities') {
    const squares = Array.from({ length: 20 }, (_, i) => i + 11).map((n) => `${n}²=${n * n}`).join(' · ');
    const cubes = Array.from({ length: 15 }, (_, i) => i + 1).map((n) => `${n}³=${n ** 3}`).join(' · ');
    bodyHtml = `
      <div class="identity-grid">
        ${IDENTITIES.map((it) => `
          <div class="identity-card">
            <div class="eyebrow" style="margin-bottom:0.2rem;">${it.name}</div>
            <div>${renderMathText(it.tex)}</div>
          </div>
        `).join('')}
      </div>
      <div class="identity-card" style="margin-top:0.75rem;">
        <div class="eyebrow">Rapid Squares (11–30)</div>
        <div style="font-family:var(--font-mono);font-size:0.78rem;line-height:1.7;color:var(--ink-soft);">${squares}</div>
      </div>
      <div class="identity-card" style="margin-top:0.6rem;">
        <div class="eyebrow">Rapid Cubes (1–15)</div>
        <div style="font-family:var(--font-mono);font-size:0.78rem;line-height:1.7;color:var(--ink-soft);">${cubes}</div>
      </div>
    `;
  } else {
    bodyHtml = `
      <div style="display:grid;gap:0.65rem;">
        ${LOGIC_RULES.map((r) => `
          <div class="identity-card">
            <div style="font-weight:700;font-size:0.9rem;color:var(--accent);margin-bottom:0.25rem;">${r.title}</div>
            <p style="font-size:0.85rem;color:var(--ink-soft);margin:0;line-height:1.52;">${r.body}</p>
          </div>
        `).join('')}
      </div>
    `;
  }

  modal.innerHTML = `
    <div class="formula-head">
      <div>
        <div class="eyebrow" style="margin:0;">Textbook Cheat-Sheet</div>
        <h2 id="formula-title" style="font-size:1.25rem;margin:0.15rem 0 0;">Speed Math &amp; Logic Vault</h2>
      </div>
      <button type="button" class="icon-btn" id="btn-close-formula" aria-label="Close formula drawer">✕</button>
    </div>
    <div class="formula-tabs">
      <div class="seg-group">
        <button type="button" class="seg-btn ${activeSheet === 'fractions' ? 'active' : ''}" data-fs="fractions">Fractions</button>
        <button type="button" class="seg-btn ${activeSheet === 'identities' ? 'active' : ''}" data-fs="identities">Identities &amp; Powers</button>
        <button type="button" class="seg-btn ${activeSheet === 'logic' ? 'active' : ''}" data-fs="logic">Logic Rules</button>
      </div>
    </div>
    <div class="formula-body">${bodyHtml}</div>
  `;

  modal.querySelector('#btn-close-formula').addEventListener('click', () => modal.close());
  modal.querySelectorAll('[data-fs]').forEach((b) => {
    b.addEventListener('click', () => {
      activeSheet = b.dataset.fs;
      renderSheet();
    });
  });
}

export function openFormulaDrawer(tab = 'fractions') {
  activeSheet = tab;
  const modal = ensureDrawer();
  renderSheet();
  if (!modal.open) modal.showModal();
}
