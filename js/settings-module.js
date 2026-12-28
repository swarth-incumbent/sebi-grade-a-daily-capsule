// Dedicated Settings & Backup Tab (Paper 2-grade UX: Theme, Free Gemini Key, Merge/Replace JSON, Offline Cache Status)

import { saveSettings, loadState, saveState, defaultState, mergeStates } from './data-loader.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function renderSettingsTab(container, { settings, state, onSettingsChange, onStateReplace, onToggleTheme, showToast }) {
  let cacheStatus = 'Checking…';
  let cachedCount = 0;
  try {
    if ('caches' in window) {
      const names = await caches.keys();
      if (names.length > 0) {
        const latest = names[names.length - 1];
        const c = await caches.open(latest);
        const keys = await c.keys();
        cachedCount = keys.length;
        cacheStatus = `Offline Ready (${latest} · ${cachedCount} assets)`;
      } else {
        cacheStatus = 'Pending first cache';
      }
    } else {
      cacheStatus = 'Cache API unavailable';
    }
  } catch {
    cacheStatus = 'Unavailable';
  }

  let storageText = 'localStorage active';
  try {
    const usedBytes = new Blob([JSON.stringify(loadState())]).size;
    storageText = `${(usedBytes / 1024).toFixed(1)} KB used in browser`;
  } catch { /* ignore */ }

  container.innerHTML = `
    <section class="section-card">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
        <div>
          <h1 style="font-size:1.65rem;margin-bottom:0.2rem;">Settings &amp; Backup</h1>
          <p style="font-size:0.86rem;color:var(--muted);margin:0;">100% self-contained study environment — zero paid services, zero cloud tracking.</p>
        </div>
        <span class="pill accent">Offline Ready</span>
      </div>
    </section>

    <section class="section-card">
      <div class="eyebrow">Appearance</div>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;">
        <div>
          <strong style="font-size:0.95rem;">Reading Theme</strong>
          <p style="font-size:0.82rem;color:var(--muted);margin:0.15rem 0 0;">Current: ${settings.theme === 'dark' ? 'Warm-Ink Dark Mode' : 'Editorial Light Mode'}</p>
        </div>
        <button type="button" class="btn btn-sm" id="btn-set-theme">Switch to ${settings.theme === 'dark' ? 'Light' : 'Dark'} Mode</button>
      </div>
    </section>

    <section class="section-card">
      <div class="eyebrow">Live Descriptive English Grading (₹0 Free Tier)</div>
      <div class="form-field">
        <label class="form-label" for="cfg-gemini-key">Free Google Gemini API Key</label>
        <input type="password" id="cfg-gemini-key" class="form-input" placeholder="AQ... or AIza..." value="${esc(settings.geminiApiKey)}" autocomplete="off" style="font-family:var(--font-mono);" />
        <p style="font-size:0.78rem;color:var(--muted);margin:0.35rem 0 0;">
          Get a free key at <strong>aistudio.google.com/apikey</strong>. Stored strictly in your own browser's <code>localStorage</code>—never committed or sent anywhere except Google's Gemini endpoint.
        </p>
      </div>

      <div class="form-field">
        <label class="form-label" for="cfg-gemini-model">Gemini Model</label>
        <select id="cfg-gemini-model" class="form-select">
          <option value="gemini-3.8-flash" ${settings.geminiModel === 'gemini-3.8-flash' ? 'selected' : ''}>gemini-3.8-flash (Recommended · Free Tier)</option>
          <option value="gemini-3.5-flash-lite" ${settings.geminiModel === 'gemini-3.5-flash-lite' ? 'selected' : ''}>gemini-3.5-flash-lite (Fast Fallback · Free Tier)</option>
          <option value="gemini-4-hydrogen" ${settings.geminiModel === 'gemini-4-hydrogen' ? 'selected' : ''}>gemini-4-hydrogen (Gemini 4 · Free Tier)</option>
        </select>
      </div>

      <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" id="btn-save-settings">Save Key &amp; Model</button>
        <button type="button" class="btn btn-ghost" id="btn-clear-key">Clear Key</button>
      </div>
    </section>

    <section class="section-card">
      <div class="eyebrow">Sync &amp; Backup (Phone ↔ Laptop)</div>
      <p style="font-size:0.86rem;color:var(--muted);margin-bottom:0.85rem;">Export your progress JSON from one device and import it on another. Choose <strong>Merge</strong> to combine progress safely, or <strong>Replace</strong> to overwrite.</p>

      <div class="form-field" style="max-width:260px;">
        <label class="form-label" for="import-mode">Import Mode</label>
        <select id="import-mode" class="form-select">
          <option value="merge">Merge (Combine safely)</option>
          <option value="replace">Replace (Overwrite local)</option>
        </select>
      </div>

      <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
        <button type="button" class="btn btn-primary btn-sm" id="btn-export-json">Export Progress (JSON)</button>
        <label class="btn btn-sm" style="cursor:pointer;">
          Import Progress (JSON)
          <input type="file" id="input-import-json" accept="application/json" style="display:none;" />
        </label>
      </div>
    </section>

    <section class="section-card">
      <div class="eyebrow">Saved Revision Deck</div>
      <div class="stat-tiles" style="margin-top:0.5rem;">
        <div class="stat-tile"><div class="stat-tile-num">${state.bookmarks.length}</div><div class="stat-tile-label">GA Facts Saved</div></div>
        <div class="stat-tile"><div class="stat-tile-num">${state.bookmarkedQs.length}</div><div class="stat-tile-label">MCQs Bookmarked</div></div>
        <div class="stat-tile"><div class="stat-tile-num">${state.flaggedQs.length}</div><div class="stat-tile-label">MCQs Flagged</div></div>
      </div>

      ${state.bookmarks.length > 0 ? `
        <div class="fact-lock-list" style="max-height:240px;overflow-y:auto;">
          ${state.bookmarks.map((b) => `
            <div class="fact-tile">
              <div class="fact-tile-head">
                <span class="pill accent">Day ${b.day} · ${esc(b.tag || 'GA')}</span>
              </div>
              <p class="fact-tile-text" style="font-size:0.86rem;">${esc(b.fact)}</p>
            </div>
          `).join('')}
        </div>
      ` : `<p style="font-size:0.84rem;color:var(--muted);margin:0.85rem 0 0;">No GA facts bookmarked yet — tap <strong>☆ Save</strong> in any GA Fact-Lock tile.</p>`}
    </section>

    <section class="section-card">
      <div class="eyebrow">Storage &amp; Offline Cache</div>
      <div style="display:grid;gap:0.55rem;font-size:0.86rem;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
          <span>Browser Storage</span>
          <span class="pill">${esc(storageText)}</span>
        </div>
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
          <span>Offline App Cache (Service Worker)</span>
          <span class="pill accent">${esc(cacheStatus)}</span>
        </div>
      </div>
      <div style="margin-top:1rem;padding-top:0.9rem;border-top:1px solid var(--line);">
        <button type="button" class="btn btn-sm" id="btn-reset-all" style="color:var(--redpen);border-color:var(--redpen-border);">Reset Local Progress</button>
      </div>
    </section>
  `;

  container.querySelector('#btn-set-theme').addEventListener('click', () => {
    if (onToggleTheme) onToggleTheme();
    renderSettingsTab(container, { settings, state, onSettingsChange, onStateReplace, onToggleTheme, showToast });
  });

  container.querySelector('#btn-save-settings').addEventListener('click', () => {
    settings.geminiApiKey = container.querySelector('#cfg-gemini-key').value.trim();
    settings.geminiModel = container.querySelector('#cfg-gemini-model').value;
    saveSettings(settings);
    if (onSettingsChange) onSettingsChange(settings);
    if (showToast) showToast('Settings saved locally.');
  });

  container.querySelector('#btn-clear-key').addEventListener('click', () => {
    container.querySelector('#cfg-gemini-key').value = '';
    settings.geminiApiKey = '';
    saveSettings(settings);
    if (onSettingsChange) onSettingsChange(settings);
    if (showToast) showToast('API key cleared from browser.');
  });

  container.querySelector('#btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(loadState(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sebi-daily-capsule-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    if (showToast) showToast('Progress backup exported!');
  });

  container.querySelector('#input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const mode = container.querySelector('#import-mode').value;
    try {
      const incoming = JSON.parse(await file.text());
      const next = mode === 'merge' ? mergeStates(loadState(), incoming) : { ...defaultState(), ...incoming };
      saveState(next);
      if (onStateReplace) onStateReplace(next);
      if (showToast) showToast(`Backup imported (${mode})!`);
    } catch {
      if (showToast) showToast('Invalid JSON backup file.');
    }
  });

  container.querySelector('#btn-reset-all').addEventListener('click', () => {
    if (confirm('Clear all quiz history, drafts, evaluations, and bookmarks from this browser? (Your API key is kept.)')) {
      const fresh = defaultState();
      saveState(fresh);
      if (onStateReplace) onStateReplace(fresh);
      if (showToast) showToast('Local progress cleared.');
    }
  });
}
