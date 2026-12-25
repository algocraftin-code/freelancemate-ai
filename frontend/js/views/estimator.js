// Estimator View — Requirements | Editable Task-Hours Table | Live Quotation + Use in Proposal
import { api, esc, money, toast } from '../api.js';
import { icon } from '../icons.js';
import { consumePrefill, getCurrency, navigate, setPrefill, state } from '../state.js';

export async function renderEstimator(root, params) {
  let estimates = await api('/api/estimates');
  const clients = await api('/api/clients');
  const cur = getCurrency();
  const defaultRate = Number(state.settings.default_hourly_rate || 1500);

  const prefill = consumePrefill('estimator');
  let draft = null;
  if (prefill) {
    draft = {
      id: null,
      client_id: prefill.client_id || '',
      title: prefill.title || 'New Project Estimate',
      requirements: prefill.requirements || '',
      hourly_rate: defaultRate,
      buffer_percent: 20,
      items: [{ task_name: 'Discovery & setup', category: 'Planning', hours: 4, rate: defaultRate }],
      risks: ['Confirm revision limit and API access upfront.'],
      notes: '',
    };
  } else if (params.get('id')) {
    draft = estimates.find((e) => e.id === Number(params.get('id'))) || estimates[0] || null;
  } else {
    draft = estimates[0] ? JSON.parse(JSON.stringify(estimates[0])) : {
      id: null, client_id: '', title: 'New Project Estimate', requirements: '',
      hourly_rate: defaultRate, buffer_percent: 20, items: [], risks: [], notes: '',
    };
  }

  function calcTotals() {
    const sub = (draft.items || []).reduce((s, it) => s + Number(it.hours || 0) * Number(it.rate || draft.hourly_rate || 0), 0);
    const hrs = (draft.items || []).reduce((s, it) => s + Number(it.hours || 0), 0);
    const buf = sub * (Number(draft.buffer_percent || 0) / 100);
    const est = sub + buf;
    return {
      hrs,
      sub: Math.round(sub),
      buf: Math.round(buf),
      est: Math.round(est),
      min: Math.round(sub * 0.95),
      max: Math.round(sub + buf * 1.4),
    };
  }

  function refreshSummary() {
    const box = root.querySelector('#est-summary-box');
    if (!box) return;
    const t = calcTotals();
    box.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:8px;font-size:13px;">
        <div style="display:flex;justify-content:space-between;"><span class="secondary">Total Hours</span><strong>${t.hrs} hrs</strong></div>
        <div style="display:flex;justify-content:space-between;"><span class="secondary">Subtotal</span><strong>${esc(money(t.sub, cur))}</strong></div>
        <div style="display:flex;justify-content:space-between;"><span class="secondary">Buffer (${esc(draft.buffer_percent)}%)</span><strong>${esc(money(t.buf, cur))}</strong></div>
        <hr style="border:none;border-top:1px solid var(--border-glass);width:100%;margin:4px 0;"/>
        <div style="display:flex;justify-content:space-between;font-size:16px;"><span>Estimated Total</span><strong style="color:#c4b5fd;">${esc(money(t.est, cur))}</strong></div>
        <div class="muted" style="font-size:11.5px;">Recommended range: ${esc(money(t.min, cur))} – ${esc(money(t.max, cur))}</div>
      </div>
    `;
  }

  function render() {
    root.innerHTML = `
      <div class="view-head">
        <div class="view-head-title">
          <div class="title-icon">${icon('calc')}</div>
          <div>
            <h1 class="page-title">Project Estimator</h1>
            <p class="page-subtitle">Break requirements into tasks, tune hours & buffer, flag risks, and send directly to Proposals.</p>
          </div>
        </div>
        <div class="view-head-actions">
          <select id="est-switcher" class="select" style="width:auto;min-width:210px;">
            <option value="new">+ New Estimate</option>
            ${estimates.map((e) => `<option value="${e.id}" ${draft?.id === e.id ? 'selected' : ''}>${esc(e.title)} (${esc(money(e.total_estimated, cur))})</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="three-pane">
        <!-- Left Requirements -->
        <section class="card">
          <h2 class="section-title" style="margin-bottom:10px;">Requirements & Settings</h2>
          <div class="field" style="margin-bottom:10px;">
            <label>Estimate Title</label>
            <input id="est-title" class="input" value="${esc(draft.title)}" placeholder="e.g. FastAPI + Razorpay MVP" />
          </div>
          <div class="field" style="margin-bottom:10px;">
            <label>Client</label>
            <select id="est-client" class="select">
              <option value="">Select client (optional)</option>
              ${clients.map((c) => `<option value="${c.id}" ${Number(draft.client_id) === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-grid" style="margin-bottom:10px;">
            <div class="field"><label>Hourly Rate (${esc(cur)})</label><input id="est-rate" type="number" class="input" value="${esc(draft.hourly_rate)}" /></div>
            <div class="field"><label>Buffer (%)</label><input id="est-buffer" type="number" class="input" value="${esc(draft.buffer_percent)}" /></div>
          </div>
          <div class="field" style="margin-bottom:12px;">
            <label>Client Requirements</label>
            <textarea id="est-reqs" class="textarea" style="min-height:130px;" placeholder="Paste requirements, features, APIs, and target deadline...">${esc(draft.requirements)}</textarea>
          </div>
          <button type="button" class="btn btn-primary btn-block" id="btn-ai-breakdown">${icon('sparkle')} AI Break into Tasks</button>
        </section>

        <!-- Center Task Table -->
        <section class="card">
          <div class="card-header">
            <h2 class="section-title">Task-wise Hours</h2>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-add-est-row">${icon('plus')} Add Task</button>
          </div>
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>Task</th><th>Hours</th><th>Rate</th><th></th></tr></thead>
              <tbody id="est-items-body">
                ${(draft.items || []).map((it, idx) => `
                  <tr>
                    <td>
                      <input class="input" data-ei-name="${idx}" value="${esc(it.task_name)}" style="padding:6px 8px;" />
                      <input class="input" data-ei-cat="${idx}" value="${esc(it.category || 'Development')}" style="padding:3px 8px;margin-top:4px;font-size:11px;color:var(--text-muted);" />
                    </td>
                    <td style="width:76px;"><input type="number" step="0.5" min="0" class="input" data-ei-hrs="${idx}" value="${esc(it.hours)}" style="padding:6px 8px;" /></td>
                    <td style="width:94px;"><input type="number" class="input" data-ei-rate="${idx}" value="${esc(it.rate)}" style="padding:6px 8px;" /></td>
                    <td style="width:36px;"><button type="button" class="btn-ghost btn-sm" data-ei-del="${idx}">&times;</button></td>
                  </tr>
                `).join('') || '<tr><td colspan="4" class="muted" style="text-align:center;padding:22px;">Click "AI Break into Tasks" or add tasks manually.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>

        <!-- Right Summary & Risks -->
        <aside class="card">
          <h2 class="section-title" style="margin-bottom:12px;">Total Quotation</h2>
          <div id="est-summary-box" style="background:rgba(124,77,255,0.1);border:1px solid var(--border-strong);border-radius:12px;padding:14px;margin-bottom:14px;"></div>
          <div style="margin-bottom:14px;">
            <strong style="font-size:12.5px;color:#fbbf24;display:flex;align-items:center;gap:6px;margin-bottom:6px;"><span style="width:15px;height:15px;display:inline-flex;flex-shrink:0;">${icon('alert')}</span> Risks & Assumptions</strong>
            <ul id="est-risks-list" style="margin:0;padding-left:18px;font-size:12px;color:var(--text-secondary);">
              ${(draft.risks || []).map((r) => `<li style="margin-bottom:4px;">${esc(r)}</li>`).join('') || '<li class="muted">No risk flags yet.</li>'}
            </ul>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            <button type="button" class="btn btn-primary btn-block" id="btn-save-est">Save Estimate</button>
            <button type="button" class="btn btn-secondary btn-block" id="btn-est-to-prop">${icon('file')} Use in Proposal →</button>
            ${draft.id ? `<button type="button" class="btn btn-danger btn-sm btn-block" id="btn-del-est">${icon('trash')} Delete Estimate</button>` : ''}
          </div>
        </aside>
      </div>
    `;

    refreshSummary();

    root.querySelector('#est-switcher').onchange = (e) => {
      if (e.target.value === 'new') {
        draft = { id: null, client_id: '', title: 'New Project Estimate', requirements: '', hourly_rate: defaultRate, buffer_percent: 20, items: [], risks: [], notes: '' };
      } else {
        const f = estimates.find((x) => x.id === Number(e.target.value));
        if (f) draft = JSON.parse(JSON.stringify(f));
      }
      render();
    };

    root.querySelector('#est-title').oninput = (e) => { draft.title = e.target.value; };
    root.querySelector('#est-client').onchange = (e) => { draft.client_id = e.target.value ? Number(e.target.value) : ''; };
    root.querySelector('#est-rate').oninput = (e) => { draft.hourly_rate = Number(e.target.value || 0); };
    root.querySelector('#est-buffer').oninput = (e) => { draft.buffer_percent = Number(e.target.value || 0); refreshSummary(); };
    root.querySelector('#est-reqs').oninput = (e) => { draft.requirements = e.target.value; };

    root.querySelectorAll('[data-ei-name]').forEach((inp) => { inp.oninput = () => { draft.items[inp.dataset.eiName].task_name = inp.value; }; });
    root.querySelectorAll('[data-ei-cat]').forEach((inp) => { inp.oninput = () => { draft.items[inp.dataset.eiCat].category = inp.value; }; });
    root.querySelectorAll('[data-ei-hrs]').forEach((inp) => { inp.oninput = () => { draft.items[inp.dataset.eiHrs].hours = Number(inp.value || 0); refreshSummary(); }; });
    root.querySelectorAll('[data-ei-rate]').forEach((inp) => { inp.oninput = () => { draft.items[inp.dataset.eiRate].rate = Number(inp.value || 0); refreshSummary(); }; });
    root.querySelectorAll('[data-ei-del]').forEach((btn) => { btn.onclick = () => { draft.items.splice(Number(btn.dataset.eiDel), 1); render(); }; });

    root.querySelector('#btn-add-est-row').onclick = () => {
      draft.items.push({ task_name: 'New task', category: 'Development', hours: 4, rate: draft.hourly_rate || defaultRate });
      render();
    };

    root.querySelector('#btn-ai-breakdown').onclick = async () => {
      if (!draft.requirements.trim()) return toast('Enter project requirements first.', 'error');
      const res = await api('/api/estimates/generate', { method: 'POST', body: { requirements: draft.requirements, hourly_rate: draft.hourly_rate } });
      draft.items = res.items;
      draft.risks = res.risks;
      toast(`Generated ${res.items.length} tasks (${res.engine})`, 'success');
      render();
    };

    root.querySelector('#btn-save-est').onclick = async () => {
      const saved = draft.id
        ? await api(`/api/estimates/${draft.id}`, { method: 'PUT', body: draft })
        : await api('/api/estimates', { method: 'POST', body: draft });
      estimates = await api('/api/estimates');
      draft = JSON.parse(JSON.stringify(saved));
      toast('Estimate saved to SQLite!', 'success');
      render();
    };

    root.querySelector('#btn-est-to-prop').onclick = () => {
      const t = calcTotals();
      setPrefill('proposals', {
        client_id: draft.client_id || '',
        estimate_id: draft.id,
        title: draft.title || 'Project Proposal',
        requirements: draft.requirements,
        scope: (draft.items || []).map((i) => `- ${i.task_name} (${i.hours} hrs)`).join('\n'),
        amount: t.est,
      });
      navigate('/proposals');
    };

    root.querySelector('#btn-del-est')?.addEventListener('click', async () => {
      if (!confirm('Delete this estimate?')) return;
      await api(`/api/estimates/${draft.id}`, { method: 'DELETE' });
      estimates = await api('/api/estimates');
      draft = estimates[0] ? JSON.parse(JSON.stringify(estimates[0])) : { id: null, client_id: '', title: 'New Estimate', requirements: '', hourly_rate: defaultRate, buffer_percent: 20, items: [], risks: [], notes: '' };
      toast('Estimate deleted');
      render();
    });
  }

  render();
}
