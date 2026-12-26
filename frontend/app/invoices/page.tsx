"use client";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

const FILTERS = ["All", "Draft", "Sent", "Paid", "Overdue"];

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [filter, setFilter] = useState("All");
  const [selected, setSelected] = useState<any>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [desc, setDesc] = useState("Development Milestone");
  const [rate, setRate] = useState("25000");

  async function load(selId?: number) {
    const list = await apiFetch<any[]>("/api/invoices");
    setInvoices(list);
    setSelected(selId ? list.find((i) => i.id === selId) : (list[0] || null));
  }
  useEffect(() => { load(); }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    const created = await apiFetch<any>("/api/invoices", {
      method: "POST",
      body: JSON.stringify({ items: [{ description: desc, qty: 1, rate: Number(rate || 0) }] }),
    });
    setShowAdd(false);
    await load(created.id);
  }

  async function payFull(id: number, due: number) {
    await apiFetch(`/api/invoices/${id}/payments`, { method: "POST", body: JSON.stringify({ amount: due }) });
    await load(id);
  }

  const visible = filter === "All" ? invoices : invoices.filter((i) => i.status === filter);
  const badgeColor = (s: string) =>
    s === "Paid" ? "bg-emerald-500/20 text-emerald-300" : s === "Overdue" ? "bg-rose-500/20 text-rose-300" : "bg-sky-500/20 text-sky-300";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#5E3FF8] to-[#8B5CF6] flex items-center justify-center text-white text-lg">🧾</div>
          <div>
            <h1 className="text-xl font-bold text-white">Invoices</h1>
            <p className="text-xs text-slate-400">Invoice list, payment status &amp; PDF preview</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="inline-flex bg-[#101536] border border-indigo-500/20 rounded-xl p-1 gap-1">
            {FILTERS.map((f) => (
              <button key={f} onClick={() => setFilter(f)} className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${filter === f ? "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white" : "text-slate-300"}`}>
                {f}
              </button>
            ))}
          </div>
          <button onClick={() => setShowAdd((s) => !s)} className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white text-xs font-semibold">+ New Invoice</button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={onCreate} className="rounded-2xl bg-[#101536] border border-indigo-500/25 p-4 grid grid-cols-1 md:grid-cols-3 gap-2.5 no-print">
          <input className="px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs" value={desc} onChange={(e) => setDesc(e.target.value)} required />
          <input className="px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs" type="number" value={rate} onChange={(e) => setRate(e.target.value)} required />
          <button className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-xs font-semibold text-white">Create Invoice</button>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-7 rounded-2xl bg-[#101536] border border-indigo-500/20 p-3 space-y-2 no-print">
          {visible.map((inv) => (
            <button
              key={inv.id}
              onClick={() => setSelected(inv)}
              className={`w-full text-left p-3.5 rounded-xl border transition flex items-center justify-between gap-3 ${
                selected?.id === inv.id ? "bg-violet-600/20 border-violet-500/45" : "bg-[#0B0F29] border-indigo-500/15 hover:border-indigo-500/35"
              }`}
            >
              <div>
                <div className="text-sm font-bold text-white">{inv.invoice_number}</div>
                <div className="text-xs text-slate-400">Due {inv.due_date || "—"}</div>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeColor(inv.status)}`}>{inv.status}</span>
              <div className="text-right">
                <div className="text-sm font-bold text-white">₹{Number(inv.total || 0).toLocaleString("en-IN")}</div>
                <div className="text-[11px] text-slate-400">Paid ₹{Number(inv.amount_paid || 0).toLocaleString("en-IN")}</div>
              </div>
            </button>
          ))}
        </section>

        {selected && (
          <section className="lg:col-span-5 rounded-2xl bg-[#101536] border border-indigo-500/20 p-4 space-y-3">
            <div className="rounded-xl bg-slate-50 text-slate-900 p-5 space-y-3 print-surface">
              <div className="flex justify-between items-start border-b-2 border-violet-600 pb-2">
                <div>
                  <div className="text-xs font-bold text-violet-700">FreelanceMate AI</div>
                  <h3 className="text-base font-bold">INVOICE</h3>
                </div>
                <div className="text-right text-xs">
                  <div className="font-bold">{selected.invoice_number}</div>
                  <div>Due {selected.due_date || "—"}</div>
                </div>
              </div>
              <div className="flex justify-between text-xs"><span>Total</span><strong>₹{Number(selected.total || 0).toLocaleString("en-IN")}</strong></div>
              <div className="flex justify-between text-xs text-emerald-700"><span>Paid</span><strong>₹{Number(selected.amount_paid || 0).toLocaleString("en-IN")}</strong></div>
              <div className="flex justify-between text-sm font-bold text-amber-700 pt-2 border-t border-slate-200">
                <span>Balance</span><span>₹{Math.max(0, Number(selected.total) - Number(selected.amount_paid)).toLocaleString("en-IN")}</span>
              </div>
            </div>
            <button onClick={() => window.print()} className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white text-xs font-semibold no-print">
              Download PDF ↓
            </button>
            {Number(selected.total) > Number(selected.amount_paid) && (
              <button
                onClick={() => payFull(selected.id, Number(selected.total) - Number(selected.amount_paid))}
                className="w-full py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs font-semibold no-print"
              >
                Record Full Payment
              </button>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
