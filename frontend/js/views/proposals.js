// Proposals View — 3-pane workspace: List & Requirements | Editor | Live Document Preview
import { api, esc, money, statusPillClass, toast } from '../api.js';
import { icon } from '../icons.js';
import { consumePrefill, getCurrency, navigate, state } from '../state.js';

export async function renderProposals(root, params) {
  let proposals = await api('/api/proposals');
  const clients = await api('/api/clients');
  const cur = getCurrency();

  const prefill = consumePrefill('proposals');
  let draft = null;
  let activeId = Number(params.get('id')) || null;

  if (prefill) {
    draft = {
      id: null,
      client_id: prefill.client_id || '',
      meeting_id: prefill.meeting_id || null,
      estimate_id: prefill.estimate_id || null,
      title: prefill.title || 'New Project Proposal',
      requirements: prefill.requirements || '',
      scope: prefill.scope || '',
      deliverables: prefill.deliverables || '',
      timeline: prefill.timeline || '',
      payment_terms: prefill.payment_terms || '50% upfront, 50% on approved delivery',
      amount: prefill.amount || 0,
      status: 'Draft',
      valid_until: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    };
  } else if (activeId) {
    draft = proposals.find((p) => p.id === activeId) || proposals[0] || null;
  } else {
    draft = proposals[0] ? { ...proposals[0] } : null;
  }

  function startNew() {
    draft = {
      id: null,
      client_id: '',
      meeting_id: null,
      estimate_id: null,
      title: '',
      requirements: '',
      scope: '',
      deliverables: '',
      timeline: '',
      payment_terms: '50% upfront, 50% on delivery',
      amount: 0,
      status: 'Draft',
      valid_until: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    };
    render();
  }

  function readForm() {
    if (!draft) return;
    draft.title = root.querySelector('#prop-title')?.value || '';
    draft.client_id = root.querySelector('#prop-client')?.value ? Number(root.querySelector('#prop-client').value) : '';
    draft.requirements = root.querySelector('#prop-reqs')?.value || '';
    draft.scope = root.querySelector('#prop-scope')?.value || '';
    draft.deliverables = root.querySelector('#prop-deliv')?.value || '';
    draft.timeline = root.querySelector('#prop-timeline')?.value || '';
    draft.payment_terms = root.querySelector('#prop-terms')?.value || '';
    draft.amount = Number(root.querySelector('#prop-amount')?.value || 0);
    draft.status = root.querySelector('#prop-status')?.value || 'Draft';
    draft.valid_until = root.querySelector('#prop-valid')?.value || '';
  }

  function updatePreview() {
    const pv = root.querySelector('#proposal-preview-box');
    if (!pv || !draft) return;
    const cl = clients.find((c) => c.id === Number(draft.client_id));
    pv.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #5e3ff8;padding-bottom:10px;margin-bottom:12px;">
        <div>
          <h2>${esc(draft.title || 'Project Proposal')}</h2>
          <p>Prepared for <strong>${esc(cl ? `${cl.name}${cl.company ? ` • ${cl.company}` : ''}` : 'Client')}</strong></p>
        </div>
        <div style="text-align:right;flex-shrink:0;">
          <div style="font-size:11px;color:#5e3ff8;font-weight:700;">PROPOSAL</div>
          <div style="font-size:18px;font-weight:800;color:#1c164d;">${esc(money(draft.amount, cur))}</div>
          <div style="font-size:11px;color:#64748b;white-space:nowrap;">Valid until ${esc(draft.valid_until || '—')}</div>
        </div>
      </div>
      <h4>Scope of Work</h4>
      <pre>${esc(draft.scope || 'Describe scope of work...')}</pre>
      <h4>Deliverables</h4>
      <pre>${esc(draft.deliverables || 'List deliverables...')}</pre>
      <h4>Timeline</h4>
      <pre>${esc(draft.timeline || 'Outline timeline milestones...')}</pre>
      <h4>Payment Terms</h4>
      <p>${esc(draft.payment_terms || '50% upfront, 50% on delivery')}</p>
      <div style="margin-top:20px;padding-top:10px;border-top:1px solid #e2e6f5;font-size:11px;color:#64748b;display:flex;justify-content:space-between;">
        <span>${esc(state.settings.profile_name || 'FreelanceMate AI')}</span>
        <span>Status: ${esc(draft.status)}</span>
      </div>
    `;
  }

  function render() {
    root.innerHTML = `
      <div class="view-head no-print">
        <div class="view-head-title">
          <div class="title-icon">${icon('file')}</div>
          <div>
            <h1 class="page-title">Proposals</h1>
            <p class="page-subtitle">Turn client requirements, meeting notes, and estimates into editable proposals.</p>
          </div>
        </div>
        <div class="view-head-actions">
          <button type="button" class="btn btn-primary" id="btn-new-prop">${icon('plus')} New Proposal</button>
        </div>
      </div>

      <div class="three-pane">
        <!-- Left List -->
        <aside class="card no-print">
          <h2 class="section-title" style="margin-bottom:10px;">Saved Proposals (${proposals.length})</h2>
          <div style="display:flex;flex-direction:column;gap:8px;max-height:600px;overflow-y:auto;">
            ${proposals.length ? proposals.map((p) => `
              <div class="kanban-card" data-pid="${p.id}" style="${draft?.id === p.id ? 'border-color:var(--violet-2);background:rgba(124,77,255,0.16);' : ''}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                  <strong style="font-size:12.5px;">${esc(p.title)}</strong>
                  <span class="pill ${statusPillClass(p.status)}">${esc(p.status)}</span>
                </div>
                <div class="company">${esc(p.client_name || 'No client')} • ${esc(money(p.amount, cur))}</div>
              </div>
            `).join('') : '<div class="muted" style="font-size:12.5px;">No proposals yet.</div>'}
          </div>
        </aside>

        <!-- Center Editor -->
        <section class="card no-print">
          ${draft ? `
            <div class="card-header">
              <h2 class="section-title">${draft.id ? 'Edit Proposal' : 'New Proposal Draft'}</h2>
              <button type="button" class="btn btn-secondary btn-sm" id="btn-ai-prop">${icon('sparkle')} AI Generate Draft</button>
            </div>
            <div class="form-grid">
              <div class="field full">
                <label>Proposal Title</label>
                <input id="prop-title" class="input" value="${esc(draft.title)}" placeholder="e.g. FastAPI Backend & Razorpay Integration" />
              </div>
              <div class="field">
                <label>Client</label>
                <select id="prop-client" class="select">
                  <option value="">Select client</option>
                  ${clients.map((c) => `<option value="${c.id}" ${Number(draft.client_id) === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>Status</label>
                <select id="prop-status" class="select">
                  ${['Draft', 'Sent', 'Accepted', 'Declined'].map((s) => `<option ${draft.status === s ? 'selected' : ''}>${s}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label>Total Amount (${esc(cur)})</label>
                <input id="prop-amount" type="number" class="input" value="${esc(draft.amount)}" />
              </div>
              <div class="field">
                <label>Valid Until</label>
                <input id="prop-valid" type="date" class="input" value="${esc(draft.valid_until)}" />
              </div>
              <div class="field full">
                <label>Client Requirements (prefilled from Meeting / Estimate)</label>
                <textarea id="prop-reqs" class="textarea" style="min-height:70px;">${esc(draft.requirements)}</textarea>
              </div>
              <div class="field full">
                <label>Scope of Work</label>
                <textarea id="prop-scope" class="textarea" style="min-height:92px;">${esc(draft.scope)}</textarea>
              </div>
              <div class="field full">
                <label>Deliverables</label>
                <textarea id="prop-deliv" class="textarea" style="min-height:74px;">${esc(draft.deliverables)}</textarea>
              </div>
              <div class="field full">
                <label>Timeline</label>
                <textarea id="prop-timeline" class="textarea" style="min-height:68px;">${esc(draft.timeline)}</textarea>
              </div>
              <div class="field full">
                <label>Payment Terms</label>
                <input id="prop-terms" class="input" value="${esc(draft.payment_terms)}" />
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;justify-content:space-between;">
              <div style="display:flex;gap:8px;">
                <button type="button" class="btn btn-primary btn-sm" id="btn-save-prop">Save Proposal</button>
                <button type="button" class="btn btn-secondary btn-sm" id="btn-mark-sent">Mark Sent</button>
              </div>
              <div style="display:flex;gap:8px;">
                ${draft.id ? `<button type="button" class="btn btn-success btn-sm" id="btn-convert-proj">${icon('rocket')} Accept → Create Project</button>` : ''}
                ${draft.id ? `<button type="button" class="btn btn-danger btn-sm" id="btn-del-prop">${icon('trash')}</button>` : ''}
              </div>
            </div>
          ` : '<div class="empty-state"><h4>Select or create a proposal</h4></div>'}
        </section>

        <!-- Right Live Preview -->
        <section class="card" style="padding:14px;">
          <div class="card-header no-print" style="margin-bottom:10px;">
            <h2 class="section-title">Live Document Preview</h2>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-print-prop">${icon('download')} Export PDF</button>
          </div>
          <div id="proposal-preview-box" class="doc-preview print-doc"></div>
        </section>
      </div>
    `;

    updatePreview();

    root.querySelector('#btn-new-prop').onclick = startNew;
    root.querySelectorAll('[data-pid]').forEach((card) => {
      card.onclick = () => {
        const found = proposals.find((p) => p.id === Number(card.dataset.pid));
        if (found) { draft = { ...found }; render(); }
      };
    });

    if (!draft) return;
    ['#prop-title', '#prop-client', '#prop-status', '#prop-amount', '#prop-valid', '#prop-reqs', '#prop-scope', '#prop-deliv', '#prop-timeline', '#prop-terms'].forEach((sel) => {
      root.querySelector(sel)?.addEventListener('input', () => { readForm(); updatePreview(); });
      root.querySelector(sel)?.addEventListener('change', () => { readForm(); updatePreview(); });
    });

    root.querySelector('#btn-ai-prop').onclick = async () => {
      readForm();
      const cl = clients.find((c) => c.id === Number(draft.client_id));
      const res = await api('/api/proposals/generate', {
        method: 'POST',
        body: { title: draft.title || 'Project Proposal', requirements: draft.requirements, client_name: cl?.name || 'Client', amount: draft.amount },
      });
      draft.scope = res.scope;
      draft.deliverables = res.deliverables;
      draft.timeline = res.timeline;
      draft.payment_terms = res.payment_terms;
      toast(`Proposal draft generated (${res.engine})`, 'success');
      render();
    };

    root.querySelector('#btn-save-prop').onclick = async () => {
      readForm();
      if (!draft.title.trim()) return toast('Proposal title is required.', 'error');
      const saved = draft.id
        ? await api(`/api/proposals/${draft.id}`, { method: 'PUT', body: draft })
        : await api('/api/proposals', { method: 'POST', body: draft });
      proposals = await api('/api/proposals');
      draft = { ...saved };
      toast('Proposal saved to SQLite!', 'success');
      render();
    };

    root.querySelector('#btn-mark-sent').onclick = async () => {
      readForm();
      draft.status = 'Sent';
      const saved = draft.id
        ? await api(`/api/proposals/${draft.id}`, { method: 'PUT', body: draft })
        : await api('/api/proposals', { method: 'POST', body: draft });
      proposals = await api('/api/proposals');
      draft = { ...saved };
      toast('Proposal marked as Sent', 'success');
      render();
    };

    root.querySelector('#btn-print-prop').onclick = () => window.print();

    root.querySelector('#btn-convert-proj')?.addEventListener('click', async () => {
      const res = await api(`/api/proposals/${draft.id}/convert`, { method: 'POST', body: {} });
      toast('Proposal accepted & Project created with milestones!', 'success');
      navigate(`/projects?id=${res.project_id}`);
    });

    root.querySelector('#btn-del-prop')?.addEventListener('click', async () => {
      if (!confirm('Delete this proposal?')) return;
      await api(`/api/proposals/${draft.id}`, { method: 'DELETE' });
      proposals = await api('/api/proposals');
      draft = proposals[0] ? { ...proposals[0] } : null;
      toast('Proposal deleted');
      render();
    });
  }

  render();
}
