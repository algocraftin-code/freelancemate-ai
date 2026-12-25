"use client";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

export default function ProposalsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [requirements, setRequirements] = useState("");
  const [amount, setAmount] = useState("45000");

  async function load() { setItems(await apiFetch<any[]>("/api/proposals")); }
  useEffect(() => { load(); }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    await apiFetch("/api/proposals", {
      method: "POST",
      body: JSON.stringify({ title, requirements, amount: Number(amount || 0) }),
    });
    setTitle(""); setRequirements("");
    await load();
  }

  async function convertToProject(id: number) {
    await apiFetch(`/api/proposals/${id}/convert`, { method: "POST" });
    await load();
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Proposals</h1>
      <form onSubmit={onCreate} className="space-y-3 p-4 rounded-2xl bg-[#101536] border border-indigo-500/20">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input className="px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" placeholder="Proposal title *" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <input className="px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" type="number" placeholder="Amount (₹)" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <textarea className="w-full px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" placeholder="Client requirements (auto-generates scope & timeline)..." value={requirements} onChange={(e) => setRequirements(e.target.value)} />
        <button className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-sm font-semibold">Generate & Save Proposal</button>
      </form>
      <div className="space-y-3">
        {items.map((p) => (
          <div key={p.id} className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20 flex justify-between items-start gap-4">
            <div>
              <div className="font-semibold">{p.title} <span className="text-xs text-violet-300">({p.status})</span></div>
              <pre className="text-xs text-slate-300 mt-1 whitespace-pre-wrap">{p.scope}</pre>
            </div>
            <div className="text-right shrink-0 space-y-2">
              <div className="font-bold text-violet-300">₹{p.amount}</div>
              {p.status !== "Accepted" && (
                <button onClick={() => convertToProject(p.id)} className="px-3 py-1 rounded-lg bg-emerald-600/30 border border-emerald-500/40 text-xs text-emerald-200">
                  Accept → Create Project
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
