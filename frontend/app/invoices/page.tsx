"use client";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<any[]>([]);
  const [desc, setDesc] = useState("Development Milestone");
  const [rate, setRate] = useState("25000");

  async function load() { setInvoices(await apiFetch<any[]>("/api/invoices")); }
  useEffect(() => { load(); }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    await apiFetch("/api/invoices", {
      method: "POST",
      body: JSON.stringify({ items: [{ description: desc, qty: 1, rate: Number(rate || 0) }] }),
    });
    await load();
  }

  async function payFull(id: number, due: number) {
    await apiFetch(`/api/invoices/${id}/payments`, { method: "POST", body: JSON.stringify({ amount: due }) });
    await load();
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Invoices & Payments</h1>
      <form onSubmit={onCreate} className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#101536] border border-indigo-500/20">
        <input className="px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" value={desc} onChange={(e) => setDesc(e.target.value)} required />
        <input className="px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" type="number" value={rate} onChange={(e) => setRate(e.target.value)} required />
        <button className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-sm font-semibold">Create Invoice</button>
      </form>
      <div className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-4 space-y-2">
        {invoices.map((inv) => {
          const due = Math.max(0, Number(inv.total) - Number(inv.amount_paid));
          return (
            <div key={inv.id} className="py-2 flex justify-between items-center border-b border-white/5 text-sm">
              <span><strong>{inv.invoice_number}</strong> • {inv.status} (Paid ₹{inv.amount_paid} / ₹{inv.total})</span>
              {due > 0 && (
                <button onClick={() => payFull(inv.id, due)} className="px-3 py-1 rounded-lg bg-emerald-600/30 border border-emerald-500/40 text-xs text-emerald-200">
                  Mark Paid (₹{due})
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
