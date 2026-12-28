// Zero-cost Settings modal: Local Gemini Free API key, Backup Export/Import & Bookmarked Facts

import { saveSettings, loadState, saveState, defaultState } from './data-loader.js';

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderSettingsModal(bodyEl, { settings, state, onSettingsChange, onStateReplace, showToast }) {
  bodyEl.innerHTML = `
    <div class="field">
      <label for="cfg-gemini-key">Free Google Gemini API Key (Live Descriptive Grading)</label>
      <input type="password" id="cfg-gemini-key" placeholder="AQ... or AIza..." value="${esc(settings.geminiApiKey)}" autocomplete="off" />
      <p class="field-hint">
        Get a ₹0 free key from <strong>aistudio.google.com</strong> → "Get API key". Stored strictly in your own browser's <code>localStorage</code>—never uploaded or committed anywhere.
      </p>
    </div>

    <div class="field">
      <label for="cfg-gemini-model">Gemini Model</label>
      <select id="cfg-gemini-model">
        <option value="gemini-3.8-flash" ${settings.geminiModel === 'gemini-3.8-flash' ? 'selected' : ''}>gemini-3.8-flash (Recommended · Free Tier)</option>
        <option value="gemini-3.5-flash-lite" ${settings.geminiModel === 'gemini-3.5-flash-lite' ? 'selected' : ''}>gemini-3.5-flash-lite (Fast · Free Tier)</option>
        <option value="gemini-4-hydrogen" ${settings.geminiModel === 'gemini-4-hydrogen' ? 'selected' : ''}>gemini-4-hydrogen (Gemini 4 · Free Tier)</option>
      </select>
    </div>

    <div style="display:flex;gap:0.5rem;margin-bottom:1.4rem;">
      <button type="button" class="btn btn-primary" id="btn-save-settings">Save Settings</button>
      <button type="button" class="btn btn-ghost" id="btn-clear-key">Clear Key</button>
    </div>

    <hr style="border:0;border-top:1px solid var(--line);margin:1.25rem 0;" />

    <h3 style="font-size:1.08rem;margin-bottom:0.5rem;">Bookmarked GA Facts (${state.bookmarks.length})</h3>
    ${state.bookmarks.length === 0 ? `<p class="field-hint" style="margin-bottom:1rem;">No facts bookmarked yet. Click "☆ Save" in any GA Fact-Lock Box to build your quick revision deck.</p>` : `
      <ul style="list-style:none;padding:0;margin:0 0 1rem;display:grid;gap:0.4rem;max-height:160px;overflow-y:auto;">
        ${state.bookmarks.map((b) => `
          <li style="font-size:0.8rem;padding:0.45rem 0.65rem;background:var(--surface-tint);border:1px solid var(--line);border-radius:6px;">
            <strong style="color:var(--accent);font-family:var(--font-mono);">D${b.day} · ${esc(b.tag || 'GA')}:</strong> ${esc(b.fact)}
          </li>
        `).join('')}
      </ul>
    `}

    <hr style="border:0;border-top:1px solid var(--line);margin:1.25rem 0;" />

    <h3 style="font-size:1.08rem;margin-bottom:0.5rem;">Sync / Backup Progress (Phone ↔ Laptop)</h3>
    <p class="field-hint" style="margin-top:0;margin-bottom:0.75rem;">Zero database needed: export your progress JSON and import it on another device anytime.</p>
    <div style="display:flex;flex-wrap:wrap;gap:0.5rem;">
      <button type="button" class="btn btn-sm" id="btn-export-json">Export Progress JSON</button>
      <label class="btn btn-sm" style="cursor:pointer;">
        Import Progress JSON
        <input type="file" id="input-import-json" accept="application/json" style="display:none;" />
      </label>
      <button type="button" class="btn btn-sm btn-ghost" id="btn-reset-all" style="color:var(--redpen);">Reset All Local Data</button>
    </div>
  `;

  bodyEl.querySelector('#btn-save-settings').addEventListener('click', () => {
    settings.geminiApiKey = bodyEl.querySelector('#cfg-gemini-key').value.trim();
    settings.geminiModel = bodyEl.querySelector('#cfg-gemini-model').value;
    saveSettings(settings);
    if (onSettingsChange) onSettingsChange(settings);
    if (showToast) showToast('Settings saved locally.');
  });

  bodyEl.querySelector('#btn-clear-key').addEventListener('click', () => {
    bodyEl.querySelector('#cfg-gemini-key').value = '';
    settings.geminiApiKey = '';
    saveSettings(settings);
    if (onSettingsChange) onSettingsChange(settings);
    if (showToast) showToast('API key removed from browser.');
  });

  bodyEl.querySelector('#btn-export-json').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(loadState(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sebi-master-progress-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    if (showToast) showToast('Progress backup exported.');
  });

  bodyEl.querySelector('#input-import-json').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      saveState({ ...defaultState(), ...parsed });
      if (onStateReplace) onStateReplace(loadState());
      if (showToast) showToast('Progress backup imported!');
    } catch {
      if (showToast) showToast('Invalid JSON backup file.');
    }
  });

  bodyEl.querySelector('#btn-reset-all').addEventListener('click', () => {
    if (confirm('Clear all quiz answers, drafts, evaluations, and bookmarks from this browser?')) {
      const fresh = defaultState();
      saveState(fresh);
      if (onStateReplace) onStateReplace(fresh);
      if (showToast) showToast('Local progress cleared.');
    }
  });
}
