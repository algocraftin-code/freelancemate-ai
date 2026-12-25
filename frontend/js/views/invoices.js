// Invoices View — status filters, KPI strip, live PDF preview, payment recording & balance updates
import { api, esc, money, openModal, statusPillClass, toast } from '../api.js';
import { icon } from '../icons.js';
import { consumePrefill, getCurrency, state } from '../state.js';

const FILTERS = ['All', 'Draft', 'Sent', 'Partially Paid', 'Paid'];

export async function renderInvoices(root, params) {
  let invoices = await api('/api/invoices');
  const clients = await api('/api/clients');
  const projects = await api('/api/projects');
  const cur = getCurrency();
  let filter = 'All';
  let activeId = Number(params.get('id')) || (invoices[0]?.id ?? null);
  let active = activeId ? await api(`/api/invoices/${activeId}`) : null;

  const prefill = consumePrefill('invoices');
  if (prefill) {
    setTimeout(() => openNewInvoiceModal(prefill), 60);
  }

  async function selectInvoice(id) {
    active = await api(`/api/invoices/${id}`);
    activeId = active.id;
    render();
  }

  function openNewInvoiceModal(pre = {}) {
    const items = pre.items || [{ description: 'Development milestone', qty: 1, rate: 25000 }];
    openModal({
      title: 'Create New Invoice',
      wide: true,
      bodyHtml: `
        <form id="new-inv-form" class="form-grid">
          <div class="field"><label>Client</label><select name="client_id" class="select"><option value="">Select client</option>${clients.map((c) => `<option value="${c.id}" ${Number(pre.client_id) === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Project</label><select name="project_id" class="select"><option value="">Optional</option>${projects.map((p) => `<option value="${p.id}" ${Number(pre.project_id) === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Due Date</label><input name="due_date" type="date" class="input" value="${new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)}" /></div>
          <div class="field"><label>Tax (%)</label><input name="tax_percent" type="number" step="0.5" class="input" value="0" /></div>
          <div class="field full"><label>Line Item Description</label><input name="desc" class="input" value="${esc(items[0].description)}" required /></div>
          <div class="field"><label>Qty</label><input name="qty" type="number" step="0.5" class="input" value="${esc(items[0].qty)}" /></div>
          <div class="field"><label>Rate (${esc(cur)})</label><input name="rate" type="number" class="input" value="${esc(items[0].rate)}" required /></div>
          <div class="field"><label>Status</label><select name="status" class="select"><option>Draft</option><option selected>Sent</option></select></div>
          <div class="field"><label>Notes</label><input name="notes" class="input" value="Thank you for your business!" /></div>
          <div class="modal-footer full" style="grid-column:1/-1;"><button type="submit" class="btn btn-primary">Create Invoice</button></div>
        </form>
      `,
      onMount: (b, close) => {
        b.querySelector('#new-inv-form').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const created = await api('/api/invoices', {
            method: 'POST',
            body: {
              client_id: fd.get('client_id') ? Number(fd.get('client_id')) : null,
              project_id: fd.get('project_id') ? Number(fd.get('project_id')) : null,
              milestone_id: pre.milestone_id || null,
              due_date: fd.get('due_date'),
              tax_percent: Number(fd.get('tax_percent') || 0),
              status: fd.get('status'),
              notes: fd.get('notes'),
              items: [{ description: fd.get('desc'), qty: Number(fd.get('qty') || 1), rate: Number(fd.get('rate') || 0) }],
            },
          });
          invoices = await api('/api/invoices');
          close();
          toast(`Invoice ${created.invoice_number} created!`, 'success');
          await selectInvoice(created.id);
        };
      },
    });
  }

  function render() {
    const filtered = filter === 'All' ? invoices : invoices.filter((i) => i.status === filter);
    const totalBilled = invoices.reduce((s, i) => s + Number(i.total || 0), 0);
    const totalPaid = invoices.reduce((s, i) => s + Number(i.amount_paid || 0), 0);
    const totalDue = Math.max(0, totalBilled - totalPaid);

    root.innerHTML = `
      <div class="view-head no-print">
        <div class="view-head-title">
          <div class="title-icon">${icon('receipt')}</div>
          <div>
            <h1 class="page-title">Invoices & Payments</h1>
            <p class="page-subtitle">Generate invoices, track partial or full payments, and export clean PDF bills.</p>
          </div>
        </div>
        <div class="view-head-actions">
          <button type="button" class="btn btn-primary" id="btn-new-inv">${icon('plus')} New Invoice</button>
        </div>
      </div>

      <div class="kpi-grid no-print" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-bottom:16px;">
        <div class="kpi-card kpi-violet" style="min-height:92px;"><div class="kpi-label">Total Billed</div><div class="kpi-value">${esc(money(totalBilled, cur))}</div></div>
        <div class="kpi-card kpi-green" style="min-height:92px;"><div class="kpi-label">Collected</div><div class="kpi-value">${esc(money(totalPaid, cur))}</div></div>
        <div class="kpi-card kpi-amber" style="min-height:92px;"><div class="kpi-label">Outstanding Balance</div><div class="kpi-value">${esc(money(totalDue, cur))}</div></div>
      </div>

      <div class="two-col" style="grid-template-columns:minmax(0,1fr) minmax(0,1.08fr);align-items:start;">
        <!-- Invoice List -->
        <section class="card no-print">
          <div class="seg-group" style="margin-bottom:12px;flex-wrap:wrap;">
            ${FILTERS.map((f) => `<button type="button" class="seg-btn ${filter === f ? 'active' : ''}" data-inv-filter="${f}">${f}</button>`).join('')}
          </div>
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>Invoice</th><th>Client</th><th>Status</th><th>Total</th><th>Due</th></tr></thead>
              <tbody>
                ${filtered.map((i) => `
                  <tr class="clickable" data-iid="${i.id}" style="${active?.id === i.id ? 'background:rgba(124,77,255,0.16);' : ''}">
                    <td><strong>${esc(i.invoice_number)}</strong></td>
                    <td class="secondary">${esc(i.client_name || '—')}</td>
                    <td><span class="pill ${statusPillClass(i.status)}">${esc(i.status)}</span></td>
                    <td>${esc(money(i.total, cur))}</td>
                    <td class="muted">${esc(i.due_date)}</td>
                  </tr>
                `).join('') || '<tr><td colspan="5" class="muted" style="text-align:center;padding:24px;">No invoices match this filter.</td></tr>'}
              </tbody>
            </table>
          </div>
        </section>

        <!-- Preview + Payment History -->
        <section class="card">
          ${active ? `
            <div class="card-header no-print">
              <div style="display:flex;align-items:center;gap:8px;">
                <h2 class="section-title">${esc(active.invoice_number)}</h2>
                <span class="pill ${statusPillClass(active.status)}">${esc(active.status)}</span>
              </div>
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-secondary btn-sm" id="btn-print-inv">${icon('download')} PDF</button>
                <button type="button" class="btn btn-danger btn-sm" id="btn-del-inv">${icon('trash')}</button>
              </div>
            </div>

            <div class="doc-preview print-doc">
              <div style="display:flex;justify-content:space-between;border-bottom:2px solid #5e3ff8;padding-bottom:10px;margin-bottom:12px;">
                <div>
                  <h2>INVOICE</h2>
                  <p><strong>${esc(state.settings.profile_name || 'Rohit Sharma')}</strong><br/>${esc(state.settings.profile_email || '')}</p>
                </div>
                <div style="text-align:right;">
                  <strong style="font-size:15px;">${esc(active.invoice_number)}</strong>
                  <p>Issued: ${esc(active.issue_date)}<br/>Due: ${esc(active.due_date)}</p>
                </div>
              </div>
              <p><strong>Bill To:</strong> ${esc(active.client_name || 'Client')} ${active.client_company ? `(${esc(active.client_company)})` : ''}</p>
              ${active.project_name ? `<p><strong>Project:</strong> ${esc(active.project_name)}</p>` : ''}
              <table>
                <thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th style="text-align:right;">Amount</th></tr></thead>
                <tbody>
                  ${(active.items || []).map((it) => `<tr><td>${esc(it.description)}</td><td>${it.qty}</td><td>${esc(money(it.rate, cur))}</td><td style="text-align:right;">${esc(money(it.amount, cur))}</td></tr>`).join('')}
                </tbody>
              </table>
              <div style="margin-top:12px;text-align:right;font-size:13px;">
                <div>Subtotal: ${esc(money(active.subtotal, cur))}</div>
                ${active.tax_percent > 0 ? `<div>Tax (${active.tax_percent}%): ${esc(money(active.tax_amount, cur))}</div>` : ''}
                <div style="font-size:17px;font-weight:800;color:#1c164d;margin-top:4px;">Total: ${esc(money(active.total, cur))}</div>
                <div style="color:#16a34a;">Paid: ${esc(money(active.amount_paid, cur))}</div>
                <div style="color:#b45309;font-weight:700;">Balance Due: ${esc(money(active.balance, cur))}</div>
              </div>
            </div>

            <div class="no-print" style="margin-top:14px;">
              <div class="section-title" style="margin-bottom:8px;">Payment History (${(active.payments || []).length})</div>
              ${(active.payments || []).map((p) => `
                <div style="display:flex;justify-content:space-between;font-size:12.5px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.05);">
                  <span>${esc(p.paid_at)} • ${esc(p.method)} ${p.reference ? `(${esc(p.reference)})` : ''}</span>
                  <strong style="color:#4ade80;">+${esc(money(p.amount, cur))}</strong>
                </div>
              `).join('') || '<div class="muted" style="font-size:12px;">No payments recorded yet.</div>'}

              ${active.balance > 0 ? `
                <form id="pay-form" style="display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:8px;margin-top:12px;">
                  <input name="amount" type="number" step="0.01" class="input" value="${active.balance}" required />
                  <select name="method" class="select"><option>Bank Transfer</option><option>UPI</option><option>Card</option><option>Cash</option></select>
                  <input name="reference" class="input" placeholder="UTR / Ref" />
                  <button type="submit" class="btn btn-success btn-sm">Record</button>
                </form>
              ` : '<div class="pill pill-green" style="margin-top:10px;">Paid in full</div>'}
            </div>
          ` : '<div class="empty-state"><h4>Select an invoice to preview</h4></div>'}
        </section>
      </div>
    `;

    root.querySelector('#btn-new-inv').onclick = () => openNewInvoiceModal();
    root.querySelectorAll('[data-inv-filter]').forEach((b) => { b.onclick = () => { filter = b.dataset.invFilter; render(); }; });
    root.querySelectorAll('[data-iid]').forEach((tr) => { tr.onclick = () => selectInvoice(Number(tr.dataset.iid)); });
    if (!active) return;
    root.querySelector('#btn-print-inv').onclick = () => window.print();
    root.querySelector('#btn-del-inv').onclick = async () => {
      if (!confirm(`Delete ${active.invoice_number}?`)) return;
      await api(`/api/invoices/${active.id}`, { method: 'DELETE' });
      invoices = await api('/api/invoices');
      active = invoices[0] ? await api(`/api/invoices/${invoices[0].id}`) : null;
      toast('Invoice deleted');
      render();
    };
    root.querySelector('#pay-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      active = await api(`/api/invoices/${active.id}/payments`, {
        method: 'POST',
        body: { amount: Number(fd.get('amount')), method: fd.get('method'), reference: fd.get('reference') },
      });
      invoices = await api('/api/invoices');
      toast('Payment recorded & balance updated!', 'success');
      render();
    });
  }

  render();
}
