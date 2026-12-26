"use client";
import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

type Row = { task_name: string; hours: number; rate: number };

export default function EstimatorPage() {
  const [estimates, setEstimates] = useState<any[]>([]);
  const [title, setTitle] = useState("Website + AI Features MVP");
  const [requirements, setRequirements] = useState("Website with AI features and payment integration.");
  const [buffer, setBuffer] = useState(15);
  const [rows, setRows] = useState<Row[]>([
    { task_name: "UI/UX Design", hours: 20, rate: 2000 },
    { task_name: "Frontend Development", hours: 30, rate: 2500 },
    { task_name: "Backend Development", hours: 30, rate: 2500 },
    { task_name: "Testing & Deploy", hours: 10, rate: 2000 },
  ]);
  const [msg, setMsg] = useState("");

  async function load() { setEstimates(await apiFetch<any[]>("/api/estimates")); }
  useEffect(() => { load(); }, []);

  const totalHours = rows.reduce((s, r) => s + Number(r.hours || 0), 0);
  const subtotal = rows.reduce((s, r) => s + Number(r.hours || 0) * Number(r.rate || 0), 0);
  const totalEst = Math.round(subtotal * (1 + Number(buffer || 0) / 100));

  function updateRow(i: number, patch: Partial<Row>) {
    setRows((prev) => prev.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    await apiFetch("/api/estimates", {
      method: "POST",
      body: JSON.stringify({ title, requirements, hourly_rate: 2000, buffer_percent: buffer, items: rows }),
    });
    setMsg("Estimate saved to PostgreSQL!");
    await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#5E3FF8] to-[#8B5CF6] flex items-center justify-center text-white text-lg">🧮</div>
        <div>
          <h1 className="text-xl font-bold text-white">Estimator</h1>
          <p className="text-xs text-slate-400">Task-wise hours, rates, risk level &amp; instant quotation</p>
        </div>
      </div>

      {msg && <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-xs">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Project Details */}
        <section className="lg:col-span-3 rounded-2xl bg-[#101536] border border-indigo-500/20 p-4 space-y-3">
          <h2 className="text-sm font-semibold text-white">Project Details</h2>
          <input className="w-full px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs text-white" value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea className="w-full px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs text-slate-200 min-h-[100px]" value={requirements} onChange={(e) => setRequirements(e.target.value)} />
          <div className="pt-2 border-t border-white/10">
            <div className="text-xs text-slate-400">Estimated Hours</div>
            <div className="text-xl font-bold text-white mt-0.5">{totalHours} hrs</div>
          </div>
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Buffer (%)</span>
            <input type="number" className="w-16 px-2 py-1 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-right" value={buffer} onChange={(e) => setBuffer(Number(e.target.value || 0))} />
          </div>
        </section>

        {/* Center: Task Hours Table */}
        <form onSubmit={onSave} className="lg:col-span-6 rounded-2xl bg-[#101536] border border-indigo-500/20 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-semibold text-white">Task Breakdown</h2>
            <button type="button" onClick={() => setRows([...rows, { task_name: "New Task", hours: 5, rate: 2000 }])} className="px-3 py-1 rounded-lg bg-white/10 text-xs font-semibold">+ Add Row</button>
          </div>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-slate-400">
              <tr><th className="py-2">Task</th><th className="py-2 w-20">Hours</th><th className="py-2 w-24">Rate (₹)</th><th className="w-8"></th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((r, i) => (
                <tr key={i}>
                  <td className="py-2 pr-2"><input className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-white" value={r.task_name} onChange={(e) => updateRow(i, { task_name: e.target.value })} /></td>
                  <td className="py-2 pr-2"><input type="number" className="w-full px-2 py-1.5 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-white" value={r.hours} onChange={(e) => updateRow(i, { hours: Number(e.target.value || 0) })} /></td>
                  <td className="py-2 pr-2"><input type="number" className="w-full px-2 py-1.5 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-white" value={r.rate} onChange={(e) => updateRow(i, { rate: Number(e.target.value || 0) })} /></td>
                  <td><button type="button" onClick={() => setRows(rows.filter((_, idx) => idx !== i))} className="text-slate-400 hover:text-rose-400">&times;</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <button type="submit" className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white">Save Estimate</button>
        </form>

        {/* Right: Total Estimate + Risk Level */}
        <aside className="lg:col-span-3 rounded-2xl bg-gradient-to-b from-[#171E4C] to-[#101536] border border-violet-500/35 p-4 space-y-4">
          <div>
            <div className="text-xs text-slate-300">Total Estimate</div>
            <div className="text-3xl font-extrabold text-white mt-1">₹{totalEst.toLocaleString("en-IN")}</div>
            <div className="text-xs text-slate-400 mt-0.5">({totalHours} hrs + {buffer}% buffer)</div>
          </div>
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30">
            <div className="text-[11px] text-slate-300">Risk Level</div>
            <div className="text-sm font-bold text-amber-300 mt-0.5">⚠️ {totalHours > 80 ? "High" : "Medium"}</div>
          </div>
          <Link href="/proposals" className="block w-full text-center py-2.5 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white text-xs font-semibold shadow-[0_6px_18px_rgba(109,74,255,0.4)]">
            Add to Proposal →
          </Link>
          <div className="text-xs text-slate-400">Saved estimates: {estimates.length}</div>
        </aside>
      </div>
    </div>
  );
}
