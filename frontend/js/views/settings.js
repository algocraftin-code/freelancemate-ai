// Settings View — Profile, AI/Ollama connection status, Audio & Consent, SQLite Backup/Demo Data
import { api, esc, toast } from '../api.js';
import { icon } from '../icons.js';

export async function renderSettings(root, _params, { refreshShellState }) {
  let tab = 'profile';
  let data = await api('/api/settings');

  async function saveFields(obj) {
    data = await api('/api/settings', { method: 'PUT', body: obj });
    await refreshShellState();
    toast('Settings saved!', 'success');
    render();
  }

  function render() {
    const s = data.settings || {};
    const ai = data.ai || {};
    const counts = data.counts || {};

    root.innerHTML = `
      <div class="view-head">
        <div class="view-head-title">
          <div class="title-icon">${icon('settings')}</div>
          <div>
            <h1 class="page-title">Settings</h1>
            <p class="page-subtitle">Configure your profile, local Ollama AI model, audio consent preferences, and SQLite data backups.</p>
          </div>
        </div>
      </div>

      <div class="settings-layout">
        <aside class="card settings-nav">
          ${[
            ['profile', 'Profile & Rates', 'users'],
            ['ai', 'AI & Ollama', 'sparkle'],
            ['audio', 'Audio & Privacy', 'mic'],
            ['data', 'Data & Backup', 'download'],
          ].map(([k, lbl, ic]) => `
            <button type="button" class="nav-item ${tab === k ? 'active' : ''}" data-stab="${k}">
              ${icon(ic)}<span>${lbl}</span>
            </button>
          `).join('')}
        </aside>

        <section class="card">
          ${tab === 'profile' ? `
            <h2 class="section-title" style="margin-bottom:14px;">Freelancer Profile</h2>
            <form id="set-profile-form" class="form-grid">
              <div class="field"><label>Full Name</label><input name="profile_name" class="input" value="${esc(s.profile_name || '')}" /></div>
              <div class="field"><label>Role / Title</label><input name="profile_role" class="input" value="${esc(s.profile_role || '')}" /></div>
              <div class="field"><label>Email</label><input name="profile_email" class="input" value="${esc(s.profile_email || '')}" /></div>
              <div class="field"><label>Currency Symbol</label><select name="currency_symbol" class="select"><option value="₹" ${s.currency_symbol === '₹' ? 'selected' : ''}>₹ (INR)</option><option value="$" ${s.currency_symbol === '$' ? 'selected' : ''}>$ (USD)</option><option value="€" ${s.currency_symbol === '€' ? 'selected' : ''}>€ (EUR)</option><option value="£" ${s.currency_symbol === '£' ? 'selected' : ''}>£ (GBP)</option></select></div>
              <div class="field"><label>Default Hourly Rate</label><input name="default_hourly_rate" type="number" class="input" value="${esc(s.default_hourly_rate || 1500)}" /></div>
              <div class="field full"><label>Verified Skills</label><input name="profile_skills" class="input" value="${esc(s.profile_skills || '')}" /></div>
              <div class="field full"><label>Short Bio</label><textarea name="profile_bio" class="textarea">${esc(s.profile_bio || '')}</textarea></div>
              <div class="full"><button type="submit" class="btn btn-primary">Save Profile</button></div>
            </form>
          ` : ''}

          ${tab === 'ai' ? `
            <h2 class="section-title" style="margin-bottom:12px;">Local AI Engine (Ollama)</h2>
            <div class="card" style="background:rgba(12,16,42,0.75);margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
              <div>
                <div style="display:flex;align-items:center;gap:8px;">
                  <span class="dot ${ai.connected ? 'dot-green' : 'dot-amber'}"></span>
                  <strong>${ai.connected ? 'Ollama Connected' : 'Ollama Offline — Using Local Smart Fallback'}</strong>
                </div>
                <div class="muted" style="font-size:12px;margin-top:3px;">
                  ${ai.connected ? `Available models: ${(ai.available_models || []).join(', ') || ai.model}` : 'All features still work locally using built-in smart templates. Install & run Ollama for full local LLM responses.'}
                </div>
              </div>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-test-ollama">Test Connection</button>
            </div>
            <form id="set-ai-form" class="form-grid">
              <div class="field"><label>Ollama Base URL</label><input name="ollama_url" class="input" value="${esc(s.ollama_url || 'http://localhost:11434')}" /></div>
              <div class="field"><label>Model Name</label><input name="ollama_model" class="input" value="${esc(s.ollama_model || 'llama3.2')}" /></div>
              <div class="full"><button type="submit" class="btn btn-primary">Save AI Settings</button></div>
            </form>
          ` : ''}

          ${tab === 'audio' ? `
            <h2 class="section-title" style="margin-bottom:12px;">Audio & Meeting Consent</h2>
            <form id="set-audio-form" class="form-grid">
              <div class="field">
                <label>Preferred Speech Language</label>
                <select name="speech_lang" class="select">
                  <option value="en-IN" ${s.speech_lang === 'en-IN' ? 'selected' : ''}>English (India)</option>
                  <option value="en-US" ${s.speech_lang === 'en-US' ? 'selected' : ''}>English (US)</option>
                  <option value="hi-IN" ${s.speech_lang === 'hi-IN' ? 'selected' : ''}>Hindi (India)</option>
                </select>
              </div>
              <div class="field full">
                <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
                  <input type="checkbox" name="audio_consent_default" ${s.audio_consent_default === '1' ? 'checked' : ''} style="accent-color:#7c4dff;" />
                  <span>Require explicit consent reminder before capturing microphone audio</span>
                </label>
              </div>
              <div class="full card" style="background:rgba(245,158,11,0.08);border-color:rgba(245,158,11,0.3);font-size:12.5px;color:var(--text-secondary);">
                <strong style="color:#fbbf24;">Honest Integration Notice:</strong> Live Google Meet / Zoom bot audio streaming is not wired. AI Meeting operates safely in local manual transcript + optional browser Web Speech API mode, and AI replies always require manual approval before speaking.
              </div>
              <div class="full"><button type="submit" class="btn btn-primary">Save Audio Preferences</button></div>
            </form>
          ` : ''}

          ${tab === 'data' ? `
            <h2 class="section-title" style="margin-bottom:12px;">SQLite Database & Backups</h2>
            <div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:16px;">
              ${Object.entries(counts).map(([k, v]) => `
                <div style="background:rgba(255,255,255,0.04);border:1px solid var(--border-subtle);border-radius:10px;padding:10px;">
                  <div class="muted" style="font-size:11px;text-transform:capitalize;">${esc(k.replace('_', ' '))}</div>
                  <strong style="font-size:18px;">${v}</strong>
                </div>
              `).join('')}
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:10px;">
              <a href="/api/data/export" class="btn btn-primary">${icon('download')} Export Full JSON Backup</a>
              <button type="button" class="btn btn-secondary" id="btn-seed-demo">Restore Sample Demo Data</button>
              <button type="button" class="btn btn-danger" id="btn-clear-data">${icon('trash')} Clear All Workspace Data</button>
            </div>
          ` : ''}
        </section>
      </div>
    `;

    root.querySelectorAll('[data-stab]').forEach((b) => { b.onclick = () => { tab = b.dataset.stab; render(); }; });
    root.querySelector('#set-profile-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      saveFields(Object.fromEntries(new FormData(e.target).entries()));
    });
    root.querySelector('#set-ai-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      saveFields(Object.fromEntries(new FormData(e.target).entries()));
    });
    root.querySelector('#btn-test-ollama')?.addEventListener('click', async () => {
      const st = await api('/api/ai/status');
      data.ai = st;
      toast(st.connected ? `Connected to Ollama (${st.model})` : 'Ollama unreachable — Local Smart Fallback active.', st.connected ? 'success' : 'info');
      render();
    });
    root.querySelector('#set-audio-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      saveFields({ speech_lang: fd.get('speech_lang'), audio_consent_default: fd.get('audio_consent_default') ? '1' : '0' });
    });
    root.querySelector('#btn-seed-demo')?.addEventListener('click', async () => {
      if (!confirm('This will replace current records with the sample demo dataset. Continue?')) return;
      await api('/api/data/seed-demo', { method: 'POST' });
      data = await api('/api/settings');
      await refreshShellState();
      toast('Sample demo data restored!', 'success');
      render();
    });
    root.querySelector('#btn-clear-data')?.addEventListener('click', async () => {
      if (!confirm('Clear ALL clients, meetings, proposals, projects, invoices, estimates, and chats?')) return;
      await api('/api/data/clear', { method: 'POST' });
      data = await api('/api/settings');
      await refreshShellState();
      toast('All workspace data cleared.');
      render();
    });
  }

  render();
}
