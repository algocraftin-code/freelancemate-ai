// Clients / CRM View — Kanban Lead Pipeline + List view + Slide-over Client Detail Drawer
import { api, esc, money, openDrawer, openModal, statusPillClass, toast } from '../api.js';
import { icon } from '../icons.js';
import { getCurrency, navigate, setPrefill } from '../state.js';

const STAGES = ['New', 'Contacted', 'Meeting', 'Proposal', 'Won', 'Lost'];

export async function renderClients(root, params) {
  let clients = await api('/api/clients');
  let viewMode = 'board';
  const cur = getCurrency();

  async function openClientDetail(id) {
    const c = await api(`/api/clients/${id}`);
    openDrawer({
      title: c.name,
      bodyHtml: `
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
          <div>
            <div class="secondary" style="font-size:13px;">${esc(c.company || 'Independent')} • ${esc(c.source || 'Direct')}</div>
            <div class="muted" style="font-size:12px;">${esc(c.email || '')} ${c.phone ? `• ${esc(c.phone)}` : ''}</div>
          </div>
          <span class="pill ${statusPillClass(c.stage)}">${esc(c.stage)}</span>
        </div>

        <div class="card" style="padding:12px;margin-bottom:12px;">
          <div style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;">
            <div>
              <div class="muted" style="font-size:11px;">Pipeline Value</div>
              <strong style="font-size:18px;">${esc(money(c.value, cur))}</strong>
            </div>
            <select id="drawer-stage" class="select" style="width:130px;">
              ${STAGES.map((s) => `<option ${c.stage === s ? 'selected' : ''}>${s}</option>`).join('')}
            </select>
          </div>
          <div class="field" style="margin-top:10px;">
            <label>Next Follow-up Date</label>
            <input id="drawer-followup" type="date" class="input" value="${esc(c.next_followup || '')}" />
          </div>
          <div class="field" style="margin-top:8px;">
            <label>Notes</label>
            <textarea id="drawer-notes" class="textarea" style="min-height:68px;">${esc(c.notes || '')}</textarea>
          </div>
          <div style="display:flex;justify-content:space-between;margin-top:10px;">
            <button type="button" class="btn btn-primary btn-sm" id="drawer-save">Save Changes</button>
            <button type="button" class="btn btn-danger btn-sm" id="drawer-delete">${icon('trash')} Delete</button>
          </div>
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px;">
          <button type="button" class="btn btn-secondary btn-sm" id="cl-go-meeting">${icon('video')} Start Meeting</button>
          <button type="button" class="btn btn-secondary btn-sm" id="cl-go-prop">${icon('file')} New Proposal</button>
          <button type="button" class="btn btn-secondary btn-sm" id="cl-go-est">${icon('calc')} Estimate</button>
        </div>

        <div class="section-title" style="margin-bottom:6px;">Linked Records</div>
        <div class="secondary" style="font-size:12.5px;display:flex;flex-direction:column;gap:8px;">
          <div><strong>Meetings (${c.meetings.length}):</strong> ${c.meetings.map((m) => `<a href="#/meeting?id=${m.id}" style="color:#a78bfa;margin-right:8px;" data-cl-nav>${esc(m.title)}</a>`).join('') || '<span class="muted">None</span>'}</div>
          <div><strong>Proposals (${c.proposals.length}):</strong> ${c.proposals.map((p) => `<a href="#/proposals?id=${p.id}" style="color:#a78bfa;margin-right:8px;" data-cl-nav>${esc(p.title)}</a>`).join('') || '<span class="muted">None</span>'}</div>
          <div><strong>Projects (${c.projects.length}):</strong> ${c.projects.map((p) => `<a href="#/projects?id=${p.id}" style="color:#a78bfa;margin-right:8px;" data-cl-nav>${esc(p.name)}</a>`).join('') || '<span class="muted">None</span>'}</div>
          <div><strong>Invoices (${c.invoices.length}):</strong> ${c.invoices.map((i) => `<a href="#/invoices?id=${i.id}" style="color:#a78bfa;margin-right:8px;" data-cl-nav>${esc(i.invoice_number)} (${esc(i.status)})</a>`).join('') || '<span class="muted">None</span>'}</div>
        </div>
      `,
      onMount: (body, close) => {
        body.querySelectorAll('[data-cl-nav]').forEach((a) => a.onclick = close);
        body.querySelector('#drawer-save').onclick = async () => {
          await api(`/api/clients/${c.id}`, {
            method: 'PATCH',
            body: {
              stage: body.querySelector('#drawer-stage').value,
              next_followup: body.querySelector('#drawer-followup').value,
              notes: body.querySelector('#drawer-notes').value,
            },
          });
          clients = await api('/api/clients');
          toast('Client updated!', 'success');
          close();
          render();
        };
        body.querySelector('#drawer-delete').onclick = async () => {
          if (!confirm(`Delete client ${c.name}?`)) return;
          await api(`/api/clients/${c.id}`, { method: 'DELETE' });
          clients = await api('/api/clients');
          toast('Client deleted');
          close();
          render();
        };
        body.querySelector('#cl-go-meeting').onclick = async () => {
          const m = await api('/api/meetings', { method: 'POST', body: { title: `${c.name} Call`, client_id: c.id } });
          close();
          navigate(`/meeting?id=${m.id}`);
        };
        body.querySelector('#cl-go-prop').onclick = () => {
          close();
          setPrefill('proposals', { client_id: c.id, title: `${c.company || c.name} Proposal`, requirements: c.notes || '', amount: c.value || 0 });
          navigate('/proposals');
        };
        body.querySelector('#cl-go-est').onclick = () => {
          close();
          setPrefill('estimator', { client_id: c.id, title: `${c.company || c.name} Estimate`, requirements: c.notes || '' });
          navigate('/estimator');
        };
      },
    });
  }

  function openAddModal() {
    openModal({
      title: 'Add New Client / Lead',
      bodyHtml: `
        <form id="add-client-form" class="form-grid">
          <div class="field"><label>Name *</label><input name="name" class="input" required placeholder="e.g. Aarav Patel" /></div>
          <div class="field"><label>Company</label><input name="company" class="input" placeholder="e.g. PixelCraft" /></div>
          <div class="field"><label>Email</label><input name="email" type="email" class="input" /></div>
          <div class="field"><label>Phone</label><input name="phone" class="input" /></div>
          <div class="field"><label>Pipeline Stage</label><select name="stage" class="select">${STAGES.map((s) => `<option>${s}</option>`).join('')}</select></div>
          <div class="field"><label>Estimated Value (${esc(cur)})</label><input name="value" type="number" class="input" value="0" /></div>
          <div class="field"><label>Source</label><input name="source" class="input" value="Direct" /></div>
          <div class="field"><label>Next Follow-up</label><input name="next_followup" type="date" class="input" /></div>
          <div class="field full"><label>Notes / Requirements</label><textarea name="notes" class="textarea"></textarea></div>
          <div class="modal-footer full" style="grid-column:1/-1;"><button type="submit" class="btn btn-primary">Save Client</button></div>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector('#add-client-form').onsubmit = async (e) => {
          e.preventDefault();
          const obj = Object.fromEntries(new FormData(e.target).entries());
          obj.value = Number(obj.value || 0);
          await api('/api/clients', { method: 'POST', body: obj });
          clients = await api('/api/clients');
          close();
          toast('Client added to pipeline!', 'success');
          render();
        };
      },
    });
  }

  function render() {
    root.innerHTML = `
      <div class="view-head">
        <div class="view-head-title">
          <div class="title-icon">${icon('users')}</div>
          <div>
            <h1 class="page-title">Clients / CRM</h1>
            <p class="page-subtitle">Manage your lead pipeline, follow-ups, and linked meetings, proposals, projects & invoices.</p>
          </div>
        </div>
        <div class="view-head-actions">
          <div class="seg-group">
            <button type="button" class="seg-btn ${viewMode === 'board' ? 'active' : ''}" data-vm="board">Pipeline</button>
            <button type="button" class="seg-btn ${viewMode === 'list' ? 'active' : ''}" data-vm="list">List</button>
          </div>
          <button type="button" class="btn btn-primary" id="btn-add-client">${icon('plus')} Add Client</button>
        </div>
      </div>

      ${viewMode === 'board' ? `
        <div class="kanban-board">
          ${STAGES.map((stage) => {
            const list = clients.filter((c) => c.stage === stage);
            return `
              <div class="kanban-col">
                <div class="kanban-col-head">
                  <span>${esc(stage)}</span>
                  <span class="pill pill-neutral">${list.length}</span>
                </div>
                ${list.map((c) => `
                  <div class="kanban-card" data-cid="${c.id}">
                    <strong>${esc(c.name)}</strong>
                    <div class="company">${esc(c.company || 'Independent')}</div>
                    <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;">
                      <span style="color:#a78bfa;font-weight:700;">${esc(money(c.value, cur))}</span>
                      ${c.next_followup ? `<span class="muted">${esc(c.next_followup)}</span>` : ''}
                    </div>
                  </div>
                `).join('') || '<div class="muted" style="font-size:11.5px;text-align:center;padding:18px 0;">Empty</div>'}
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="card table-wrap">
          <table class="table">
            <thead><tr><th>Client</th><th>Company</th><th>Stage</th><th>Value</th><th>Next Follow-up</th><th>Source</th></tr></thead>
            <tbody>
              ${clients.map((c) => `
                <tr class="clickable" data-cid="${c.id}">
                  <td><strong>${esc(c.name)}</strong></td>
                  <td class="secondary">${esc(c.company || '—')}</td>
                  <td><span class="pill ${statusPillClass(c.stage)}">${esc(c.stage)}</span></td>
                  <td>${esc(money(c.value, cur))}</td>
                  <td class="muted">${esc(c.next_followup || '—')}</td>
                  <td class="muted">${esc(c.source || 'Direct')}</td>
                </tr>
              `).join('') || '<tr><td colspan="6" class="muted" style="text-align:center;padding:24px;">No clients yet.</td></tr>'}
            </tbody>
          </table>
        </div>
      `}
    `;

    root.querySelector('#btn-add-client').onclick = openAddModal;
    root.querySelectorAll('[data-vm]').forEach((b) => { b.onclick = () => { viewMode = b.dataset.vm; render(); }; });
    root.querySelectorAll('[data-cid]').forEach((el) => { el.onclick = () => openClientDetail(Number(el.dataset.cid)); });
  }

  render();
  if (params.get('id')) openClientDetail(Number(params.get('id')));
}
