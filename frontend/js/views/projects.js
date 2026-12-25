// Projects View — milestones (create invoice!), task board/list/timeline, deadlines & detail drawer
import { api, esc, money, openModal, statusPillClass, toast } from '../api.js';
import { icon } from '../icons.js';
import { getCurrency, navigate, setPrefill } from '../state.js';

const TASK_COLS = ['Todo', 'In Progress', 'Review', 'Done'];

export async function renderProjects(root, params) {
  let projects = await api('/api/projects');
  const clients = await api('/api/clients');
  const cur = getCurrency();
  let activeId = Number(params.get('id')) || (projects[0]?.id ?? null);
  let active = activeId ? await api(`/api/projects/${activeId}`) : null;
  let taskView = 'board';

  async function selectProject(id) {
    active = await api(`/api/projects/${id}`);
    activeId = active.id;
    projects = await api('/api/projects');
    render();
  }

  function openNewProjectModal() {
    openModal({
      title: 'Create New Project',
      bodyHtml: `
        <form id="new-proj-form" class="form-grid">
          <div class="field full"><label>Project Name *</label><input name="name" class="input" required /></div>
          <div class="field"><label>Client</label><select name="client_id" class="select"><option value="">Optional</option>${clients.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Budget (${esc(cur)})</label><input name="budget" type="number" class="input" value="0" /></div>
          <div class="field"><label>Status</label><select name="status" class="select"><option>Planning</option><option>In Progress</option><option>Review</option><option>On Hold</option><option>Completed</option></select></div>
          <div class="field"><label>Due Date</label><input name="due_date" type="date" class="input" /></div>
          <div class="field full"><label>Description</label><textarea name="description" class="textarea"></textarea></div>
          <div class="modal-footer full" style="grid-column:1/-1;"><button type="submit" class="btn btn-primary">Create Project</button></div>
        </form>
      `,
      onMount: (body, close) => {
        body.querySelector('#new-proj-form').onsubmit = async (e) => {
          e.preventDefault();
          const obj = Object.fromEntries(new FormData(e.target).entries());
          obj.budget = Number(obj.budget || 0);
          obj.client_id = obj.client_id ? Number(obj.client_id) : null;
          const created = await api('/api/projects', { method: 'POST', body: obj });
          close();
          toast('Project created!', 'success');
          await selectProject(created.id);
        };
      },
    });
  }

  function render() {
    root.innerHTML = `
      <div class="view-head">
        <div class="view-head-title">
          <div class="title-icon">${icon('folder')}</div>
          <div>
            <h1 class="page-title">Projects & Tasks</h1>
            <p class="page-subtitle">Track milestones, task boards, deadlines, and create invoices straight from completed milestones.</p>
          </div>
        </div>
        <div class="view-head-actions">
          ${projects.length ? `
            <select id="proj-switch" class="select" style="width:auto;min-width:210px;">
              ${projects.map((p) => `<option value="${p.id}" ${active?.id === p.id ? 'selected' : ''}>${esc(p.name)} (${p.progress}%)</option>`).join('')}
            </select>
          ` : ''}
          <button type="button" class="btn btn-primary" id="btn-new-proj">${icon('plus')} New Project</button>
        </div>
      </div>

      ${!active ? `
        <div class="card empty-state">
          ${icon('folder')}
          <h4>No projects yet</h4>
          <p>Accept a proposal or create a project directly to start tracking tasks and milestones.</p>
          <button type="button" class="btn btn-primary" id="btn-empty-proj">${icon('plus')} Create Project</button>
        </div>
      ` : `
        <!-- Project Summary Header -->
        <div class="card" style="margin-bottom:16px;">
          <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;align-items:center;">
            <div>
              <div style="display:flex;align-items:center;gap:10px;">
                <h2 style="margin:0;font-size:19px;">${esc(active.name)}</h2>
                <span class="pill ${statusPillClass(active.status)}">${esc(active.status)}</span>
              </div>
              <div class="secondary" style="font-size:12.5px;margin-top:3px;">
                ${esc(active.client_name || 'No client')} • Budget ${esc(money(active.budget, cur))} ${active.due_date ? `• Due ${esc(active.due_date)}` : ''}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:12px;">
              <select id="proj-status-sel" class="select" style="width:auto;">
                ${['Planning', 'In Progress', 'Review', 'On Hold', 'Completed'].map((s) => `<option ${active.status === s ? 'selected' : ''}>${s}</option>`).join('')}
              </select>
              <div style="width:150px;">
                <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px;"><span>Progress</span><strong>${active.progress}%</strong></div>
                <div class="progress"><div style="width:${active.progress}%;background:var(--violet-gradient);"></div></div>
              </div>
            </div>
          </div>
        </div>

        <!-- Milestones -->
        <div class="card" style="margin-bottom:16px;">
          <div class="card-header">
            <h2 class="section-title">Milestones (${active.milestones.length})</h2>
            <form id="ms-form" style="display:flex;gap:6px;flex-wrap:wrap;">
              <input name="title" class="input" placeholder="Add milestone..." style="width:190px;padding:6px 10px;" required />
              <input name="amount" type="number" class="input" placeholder="Amount" style="width:100px;padding:6px 10px;" />
              <input name="due_date" type="date" class="input" style="width:140px;padding:6px 10px;" />
              <button type="submit" class="btn btn-secondary btn-sm">Add</button>
            </form>
          </div>
          ${active.milestones.length ? active.milestones.map((m) => `
            <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,0.05);">
              <label style="display:flex;align-items:center;gap:9px;cursor:pointer;">
                <input type="checkbox" data-ms-toggle="${m.id}" ${m.completed ? 'checked' : ''} style="accent-color:#22c55e;width:16px;height:16px;" />
                <span style="${m.completed ? 'text-decoration:line-through;color:var(--text-muted);' : 'font-weight:500;'}">${esc(m.title)}</span>
              </label>
              <div style="display:flex;align-items:center;gap:10px;">
                <span class="muted" style="font-size:12px;">${esc(m.due_date || 'No date')}</span>
                <strong style="font-size:13px;color:#c4b5fd;">${esc(money(m.amount, cur))}</strong>
                <button type="button" class="btn btn-secondary btn-sm" data-ms-invoice="${m.id}">${icon('receipt')} Create Invoice</button>
              </div>
            </div>
          `).join('') : '<div class="muted" style="font-size:12.5px;">Add milestones to track deliverable billing.</div>'}
        </div>

        <!-- Tasks Header -->
        <div class="card">
          <div class="card-header">
            <h2 class="section-title">Tasks (${active.tasks.length})</h2>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
              <div class="seg-group">
                <button type="button" class="seg-btn ${taskView === 'board' ? 'active' : ''}" data-tv="board">Board</button>
                <button type="button" class="seg-btn ${taskView === 'list' ? 'active' : ''}" data-tv="list">List</button>
              </div>
              <button type="button" class="btn btn-primary btn-sm" id="btn-add-task">${icon('plus')} Add Task</button>
            </div>
          </div>

          ${taskView === 'board' ? `
            <div class="task-board">
              ${TASK_COLS.map((col) => {
                const items = active.tasks.filter((t) => t.status === col);
                return `
                  <div class="kanban-col">
                    <div class="kanban-col-head"><span>${col}</span><span class="pill pill-neutral">${items.length}</span></div>
                    ${items.map((t) => `
                      <div class="kanban-card" data-tid="${t.id}">
                        <div style="display:flex;justify-content:space-between;gap:6px;align-items:flex-start;">
                          <strong style="font-size:12.5px;">${esc(t.title)}</strong>
                          <span class="pill ${statusPillClass(t.priority)}">${esc(t.priority)}</span>
                        </div>
                        <div class="company">${esc(t.due_date || 'No due date')}</div>
                        <select class="select" data-move-task="${t.id}" style="padding:4px 8px;font-size:11.5px;" onclick="event.stopPropagation();">
                          ${TASK_COLS.map((c) => `<option ${t.status === c ? 'selected' : ''}>${c}</option>`).join('')}
                        </select>
                      </div>
                    `).join('') || '<div class="muted" style="font-size:11.5px;text-align:center;padding:16px 0;">Empty</div>'}
                  </div>
                `;
              }).join('')}
            </div>
          ` : `
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th>Task</th><th>Status</th><th>Priority</th><th>Due Date</th><th></th></tr></thead>
                <tbody>
                  ${active.tasks.map((t) => `
                    <tr>
                      <td><strong>${esc(t.title)}</strong><div class="muted" style="font-size:11.5px;">${esc(t.description || '')}</div></td>
                      <td>
                        <select class="select" data-move-task="${t.id}" style="width:130px;padding:4px 8px;">
                          ${TASK_COLS.map((c) => `<option ${t.status === c ? 'selected' : ''}>${c}</option>`).join('')}
                        </select>
                      </td>
                      <td><span class="pill ${statusPillClass(t.priority)}">${esc(t.priority)}</span></td>
                      <td class="muted">${esc(t.due_date || '—')}</td>
                      <td><button type="button" class="btn btn-ghost btn-sm" data-del-task="${t.id}">${icon('trash')}</button></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `}
    `;

    root.querySelector('#btn-new-proj').onclick = openNewProjectModal;
    root.querySelector('#btn-empty-proj')?.addEventListener('click', openNewProjectModal);
    root.querySelector('#proj-switch')?.addEventListener('change', (e) => selectProject(Number(e.target.value)));
    if (!active) return;

    root.querySelector('#proj-status-sel').onchange = async (e) => {
      active = await api(`/api/projects/${active.id}`, { method: 'PATCH', body: { status: e.target.value } });
      toast('Project status updated', 'success');
      render();
    };

    root.querySelector('#ms-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      active = await api(`/api/projects/${active.id}/milestones`, {
        method: 'POST',
        body: { title: fd.get('title'), amount: Number(fd.get('amount') || 0), due_date: fd.get('due_date') || '' },
      });
      toast('Milestone added', 'success');
      render();
    };

    root.querySelectorAll('[data-ms-toggle]').forEach((cb) => {
      cb.onchange = async () => {
        active = await api(`/api/milestones/${cb.dataset.msToggle}`, { method: 'PATCH', body: { completed: cb.checked } });
        render();
      };
    });

    root.querySelectorAll('[data-ms-invoice]').forEach((btn) => {
      btn.onclick = () => {
        const ms = active.milestones.find((m) => m.id === Number(btn.dataset.msInvoice));
        if (!ms) return;
        setPrefill('invoices', {
          client_id: active.client_id,
          project_id: active.id,
          milestone_id: ms.id,
          items: [{ description: `${active.name} — ${ms.title}`, qty: 1, rate: ms.amount || 0 }],
        });
        navigate('/invoices');
      };
    });

    root.querySelectorAll('[data-tv]').forEach((b) => { b.onclick = () => { taskView = b.dataset.tv; render(); }; });

    root.querySelector('#btn-add-task').onclick = () => {
      openModal({
        title: 'Add Task',
        bodyHtml: `
          <form id="add-task-form" class="form-grid">
            <div class="field full"><label>Task Title *</label><input name="title" class="input" required /></div>
            <div class="field"><label>Status</label><select name="status" class="select">${TASK_COLS.map((c) => `<option>${c}</option>`).join('')}</select></div>
            <div class="field"><label>Priority</label><select name="priority" class="select"><option>Low</option><option selected>Medium</option><option>High</option><option>Urgent</option></select></div>
            <div class="field full"><label>Due Date</label><input name="due_date" type="date" class="input" /></div>
            <div class="field full"><label>Description</label><textarea name="description" class="textarea"></textarea></div>
            <div class="modal-footer full" style="grid-column:1/-1;"><button type="submit" class="btn btn-primary">Save Task</button></div>
          </form>
        `,
        onMount: (b, close) => {
          b.querySelector('#add-task-form').onsubmit = async (e) => {
            e.preventDefault();
            const obj = Object.fromEntries(new FormData(e.target).entries());
            active = await api(`/api/projects/${active.id}/tasks`, { method: 'POST', body: obj });
            close();
            toast('Task added', 'success');
            render();
          };
        },
      });
    };

    root.querySelectorAll('[data-move-task]').forEach((sel) => {
      sel.onchange = async () => {
        active = await api(`/api/tasks/${sel.dataset.moveTask}`, { method: 'PATCH', body: { status: sel.value } });
        toast('Task updated');
        render();
      };
    });

    root.querySelectorAll('[data-del-task]').forEach((btn) => {
      btn.onclick = async () => {
        active = await api(`/api/tasks/${btn.dataset.delTask}`, { method: 'DELETE' });
        render();
      };
    });
  }

  render();
}
