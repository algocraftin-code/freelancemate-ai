// Analytics View — Revenue trend, conversion funnel, project status, pending payments & CSV export
import { api, esc, money, statusPillClass } from '../api.js';
import { renderAreaChart } from '../charts.js';
import { icon } from '../icons.js';
import { getCurrency } from '../state.js';

export async function renderAnalytics(root) {
  let range = '3M';
  let clientId = '';
  const cur = getCurrency();

  async function loadAndRender() {
    const q = new URLSearchParams({ range });
    if (clientId) q.set('client_id', clientId);
    const data = await api(`/api/analytics?${q.toString()}`);
    const k = data.kpis;
    const maxProp = Math.max(...(data.proposals_by_status.map((x) => x.c)), 1);
    const maxProj = Math.max(...(data.projects_by_status.map((x) => x.c)), 1);

    root.innerHTML = `
      <div class="view-head">
        <div class="view-head-title">
          <div class="title-icon">${icon('chart')}</div>
          <div>
            <h1 class="page-title">Analytics</h1>
            <p class="page-subtitle">Real SQLite metrics from your invoices, payments, proposals, and projects.</p>
          </div>
        </div>
        <div class="view-head-actions">
          <select id="an-client" class="select" style="width:auto;min-width:160px;">
            <option value="">All Clients</option>
            ${data.clients.map((c) => `<option value="${c.id}" ${String(c.id) === clientId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}
          </select>
          <div class="seg-group">
            ${['7D', '30D', '3M', '1Y'].map((r) => `<button type="button" class="seg-btn ${range === r ? 'active' : ''}" data-ar="${r}">${r}</button>`).join('')}
          </div>
          <a href="/api/analytics/export" class="btn btn-secondary btn-sm">${icon('download')} Export CSV</a>
        </div>
      </div>

      <section class="kpi-grid" style="margin-bottom:16px;">
        <div class="kpi-card kpi-violet" style="min-height:96px;"><div class="kpi-label">Revenue (${range})</div><div class="kpi-value">${esc(money(k.range_revenue, cur))}</div></div>
        <div class="kpi-card kpi-green" style="min-height:96px;"><div class="kpi-label">Total Collected</div><div class="kpi-value">${esc(money(k.total_collected, cur))}</div></div>
        <div class="kpi-card kpi-amber" style="min-height:96px;"><div class="kpi-label">Pending Payments</div><div class="kpi-value">${esc(money(k.outstanding, cur))}</div></div>
        <div class="kpi-card kpi-blue" style="min-height:96px;"><div class="kpi-label">Proposal Conversion</div><div class="kpi-value">${k.conversion_rate}%</div><div class="muted" style="font-size:11px;">${k.accepted_proposals}/${k.total_proposals} accepted</div></div>
      </section>

      <section class="card" style="margin-bottom:16px;">
        <div class="card-header"><h2 class="section-title">Revenue Trend (${range})</h2></div>
        ${k.range_revenue > 0
          ? '<div class="chart-container" id="an-chart"></div>'
          : '<div class="empty-state"><h4>No payments recorded in this range</h4><p>Record invoice payments to see real revenue trends here (no fake numbers).</p></div>'}
      </section>

      <div class="two-col" style="margin-bottom:16px;">
        <section class="card">
          <h2 class="section-title" style="margin-bottom:12px;">Proposal Funnel</h2>
          ${data.proposals_by_status.length ? data.proposals_by_status.map((p) => `
            <div class="hbar-row">
              <span class="hbar-label">${esc(p.status)}</span>
              <div class="hbar-track"><div class="hbar-fill" style="width:${Math.round((p.c / maxProp) * 100)}%;background:var(--violet-gradient);"></div></div>
              <span class="hbar-val">${p.c}</span>
            </div>
          `).join('') : '<div class="muted" style="font-size:12.5px;">No proposals yet.</div>'}
        </section>

        <section class="card">
          <h2 class="section-title" style="margin-bottom:12px;">Projects by Status</h2>
          ${data.projects_by_status.length ? data.projects_by_status.map((p) => `
            <div class="hbar-row">
              <span class="hbar-label">${esc(p.status)}</span>
              <div class="hbar-track"><div class="hbar-fill" style="width:${Math.round((p.c / maxProj) * 100)}%;background:linear-gradient(90deg,#38bdf8,#22c55e);"></div></div>
              <span class="hbar-val">${p.c}</span>
            </div>
          `).join('') : '<div class="muted" style="font-size:12.5px;">No projects yet.</div>'}
        </section>
      </div>

      <section class="card">
        <h2 class="section-title" style="margin-bottom:10px;">Pending Payments (${data.pending_invoices.length})</h2>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>Invoice</th><th>Client</th><th>Status</th><th>Due Date</th><th>Balance</th></tr></thead>
            <tbody>
              ${data.pending_invoices.map((i) => {
                const bal = Math.max(0, Number(i.total) - Number(i.amount_paid));
                return `
                  <tr class="clickable" onclick="location.hash='#/invoices?id=${i.id}'">
                    <td><strong>${esc(i.invoice_number)}</strong></td>
                    <td class="secondary">${esc(i.client_name || '—')}</td>
                    <td><span class="pill ${statusPillClass(i.status)}">${esc(i.status)}</span></td>
                    <td class="muted">${esc(i.due_date)}</td>
                    <td style="color:#fbbf24;font-weight:600;">${esc(money(bal, cur))}</td>
                  </tr>
                `;
              }).join('') || '<tr><td colspan="5" class="muted" style="text-align:center;padding:18px;">No pending invoices!</td></tr>'}
            </tbody>
          </table>
        </div>
      </section>
    `;

    if (k.range_revenue > 0) renderAreaChart(root.querySelector('#an-chart'), data.earnings.points, cur);
    root.querySelectorAll('[data-ar]').forEach((b) => { b.onclick = () => { range = b.dataset.ar; loadAndRender(); }; });
    root.querySelector('#an-client').onchange = (e) => { clientId = e.target.value; loadAndRender(); };
  }

  await loadAndRender();
}
