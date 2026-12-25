// Technical Assistant View — Code Editor left | Explanation/Debug/Docs/Refactor right (never auto-modifies files)
import { api, bindCodeCopy, copyText, esc, renderMarkdown, toast } from '../api.js';
import { icon } from '../icons.js';

const MODES = ['Explain', 'Debug', 'Documentation', 'Refactor'];

export async function renderTechnical(root) {
  let savedNotes = await api('/api/technical');
  let mode = 'Explain';
  let language = 'python';
  let title = '';
  let inputCode = '';
  let outputText = '';
  let engine = '';

  function render() {
    const mdHtml = outputText ? renderMarkdown(outputText).html : '';
    root.innerHTML = `
      <div class="view-head">
        <div class="view-head-title">
          <div class="title-icon">${icon('wrench')}</div>
          <div>
            <h1 class="page-title">Technical Assistant</h1>
            <p class="page-subtitle">Explain, debug, document, or plan refactors safely. AI never auto-modifies your local files.</p>
          </div>
        </div>
        <div class="view-head-actions">
          <div class="seg-group">
            ${MODES.map((m) => `<button type="button" class="seg-btn ${mode === m ? 'active' : ''}" data-tmode="${m}">${m}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="two-col" style="align-items:start;">
        <!-- Code Input -->
        <section class="card">
          <div class="card-header">
            <h2 class="section-title">Code / Error / API Requirements</h2>
            <select id="tech-lang" class="select" style="width:128px;padding:6px 10px;">
              ${['python', 'javascript', 'typescript', 'sql', 'bash', 'json', 'html'].map((l) => `<option ${language === l ? 'selected' : ''}>${l}</option>`).join('')}
            </select>
          </div>
          <input id="tech-title" class="input" placeholder="Optional note title (e.g. Webhook HMAC check)" value="${esc(title)}" style="margin-bottom:10px;" />
          <textarea id="tech-code" class="textarea mono" style="min-height:290px;font-size:12.5px;background:#070a1c;" placeholder="Paste code snippet, error traceback, or API requirement here...">${esc(inputCode)}</textarea>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:8px;flex-wrap:wrap;">
            <span class="muted" style="font-size:11.5px;">Read-only analysis • Copy suggestions manually</span>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-primary" id="btn-analyze">${icon('sparkle')} Analyze (${mode})</button>
            </div>
          </div>
        </section>

        <!-- Suggestion Output -->
        <section class="card">
          <div class="card-header">
            <div class="card-header-left">
              <h2 class="section-title">AI Analysis & Suggestions</h2>
              ${engine ? `<span class="pill pill-violet">${esc(engine)}</span>` : ''}
            </div>
            ${outputText ? `
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-tech-copy">${icon('copy')} Copy</button>
                <button type="button" class="btn btn-primary btn-sm" id="btn-tech-save">Save Note</button>
              </div>
            ` : ''}
          </div>
          <div id="tech-output" class="md-body" style="min-height:290px;">
            ${mdHtml || '<div class="empty-state"><h4>Paste code on the left to get started</h4><p>Choose Explain, Debug, Documentation, or Refactor mode above.</p></div>'}
          </div>
        </section>
      </div>

      <!-- Saved Technical Notes -->
      <section class="card" style="margin-top:16px;">
        <h2 class="section-title" style="margin-bottom:10px;">Saved Technical Notes (${savedNotes.length})</h2>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Title</th><th>Mode</th><th>Language</th><th>Created</th><th></th></tr></thead>
            <tbody>
              ${savedNotes.map((n) => `
                <tr class="clickable" data-tn="${n.id}">
                  <td><strong>${esc(n.title)}</strong></td>
                  <td><span class="pill pill-violet">${esc(n.mode)}</span></td>
                  <td class="mono muted">${esc(n.language)}</td>
                  <td class="muted">${esc((n.created_at || '').slice(0, 10))}</td>
                  <td><button type="button" class="btn-ghost btn-sm" data-del-tn="${n.id}">&times;</button></td>
                </tr>
              `).join('') || '<tr><td colspan="5" class="muted" style="text-align:center;padding:18px;">No saved technical notes yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;

    bindCodeCopy(root.querySelector('#tech-output'));

    root.querySelectorAll('[data-tmode]').forEach((b) => { b.onclick = () => { mode = b.dataset.tmode; render(); }; });
    root.querySelector('#tech-lang').onchange = (e) => { language = e.target.value; };
    root.querySelector('#tech-title').oninput = (e) => { title = e.target.value; };
    root.querySelector('#tech-code').oninput = (e) => { inputCode = e.target.value; };

    root.querySelector('#btn-analyze').onclick = async () => {
      if (!inputCode.trim()) return toast('Paste code or an error log first.', 'error');
      const res = await api('/api/technical/analyze', { method: 'POST', body: { mode, language, input_code: inputCode } });
      outputText = res.output_text;
      engine = res.engine;
      toast(`Analysis ready (${engine})`, 'success');
      render();
    };

    root.querySelector('#btn-tech-copy')?.addEventListener('click', () => copyText(outputText, 'Analysis copied!'));
    root.querySelector('#btn-tech-save')?.addEventListener('click', async () => {
      await api('/api/technical', {
        method: 'POST',
        body: { title: title || `${mode} (${language})`, mode, language, input_code: inputCode, output_text: outputText, engine },
      });
      savedNotes = await api('/api/technical');
      toast('Technical note saved to SQLite!', 'success');
      render();
    });

    root.querySelectorAll('[data-tn]').forEach((tr) => {
      tr.onclick = (e) => {
        if (e.target.closest('[data-del-tn]')) return;
        const n = savedNotes.find((x) => x.id === Number(tr.dataset.tn));
        if (n) { title = n.title; mode = n.mode; language = n.language; inputCode = n.input_code; outputText = n.output_text; engine = n.engine; render(); }
      };
    });
    root.querySelectorAll('[data-del-tn]').forEach((btn) => {
      btn.onclick = async (e) => {
        e.stopPropagation();
        await api(`/api/technical/${btn.dataset.delTn}`, { method: 'DELETE' });
        savedNotes = await api('/api/technical');
        toast('Note deleted');
        render();
      };
    });
  }

  render();
}
