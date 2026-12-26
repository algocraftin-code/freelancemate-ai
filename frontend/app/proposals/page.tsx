"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "../../services/api";

export default function ProposalsPage() {
  const router = useRouter();
  const [items, setItems] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  const [title, setTitle] = useState("Proposal for TechNova Pvt. Ltd.");
  const [clientId, setClientId] = useState("");
  const [requirements, setRequirements] = useState("Need a modern website with AI features, payment integration and mobile responsive design.");
  const [scope, setScope] = useState("Dear Client,\n\nThank you for your interest. Here is our proposal for the modern website project with FastAPI backend, Razorpay checkout, and responsive UI.");
  const [timeline, setTimeline] = useState("Week 1: Architecture & UI\nWeek 2: Payment integration & QA");
  const [amount, setAmount] = useState("65000");
  const [msg, setMsg] = useState("");

  async function load() {
    const [p, c] = await Promise.all([apiFetch<any[]>("/api/proposals"), apiFetch<any[]>("/api/clients")]);
    setItems(p);
    setClients(c);
  }
  useEffect(() => { load(); }, []);

  async function onSave(e: FormEvent, status = "Draft") {
    e.preventDefault();
    await apiFetch("/api/proposals", {
      method: "POST",
      body: JSON.stringify({ title, client_id: clientId ? Number(clientId) : null, requirements, scope, timeline, amount: Number(amount || 0), status }),
    });
    setMsg(status === "Sent" ? "Proposal saved & marked as Sent!" : "Proposal draft saved!");
    await load();
  }

  async function convertToProject(id: number) {
    await apiFetch(`/api/proposals/${id}/convert`, { method: "POST" });
    router.push("/projects");
  }

  const selectedClient = clients.find((c) => c.id === Number(clientId));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#5E3FF8] to-[#8B5CF6] flex items-center justify-center text-white text-lg">📄</div>
          <div>
            <h1 className="text-xl font-bold text-white">Proposals</h1>
            <p className="text-xs text-slate-400">Client requirements, editable proposal, and live cover preview</p>
          </div>
        </div>
        <button onClick={() => window.print()} className="px-3.5 py-2 rounded-xl bg-[#101536] border border-indigo-500/20 text-xs font-semibold text-slate-200 no-print">
          Download PDF ↓
        </button>
      </div>

      {msg && <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-xs">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Client Requirements & Key Points */}
        <section className="lg:col-span-3 rounded-2xl bg-[#101536] border border-indigo-500/20 p-4 space-y-3 no-print">
          <h2 className="text-sm font-semibold text-white">Client Requirements</h2>
          <select className="w-full px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs text-slate-200" value={clientId} onChange={(e) => setClientId(e.target.value)}>
            <option value="">Select client (optional)</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <textarea className="w-full px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs text-slate-200 min-h-[110px]" value={requirements} onChange={(e) => setRequirements(e.target.value)} />
          <div className="space-y-1.5 text-xs text-slate-300 pt-1">
            <div className="font-semibold text-slate-200">Key Points:</div>
            <div>✅ Modern UI/UX</div>
            <div>✅ Secure Payments</div>
            <div>✅ Mobile Responsive</div>
          </div>
          <div className="pt-2 border-t border-white/10 space-y-1.5">
            <div className="text-xs font-semibold text-slate-300">Saved ({items.length})</div>
            {items.slice(0, 4).map((p) => (
              <div key={p.id} className="p-2 rounded-lg bg-[#0B0F29] border border-indigo-500/15 text-xs flex justify-between items-center gap-2">
                <span className="truncate">{p.title}</span>
                {p.status !== "Accepted" ? (
                  <button onClick={() => convertToProject(p.id)} className="text-[11px] text-emerald-400 shrink-0 hover:underline">Accept</button>
                ) : <span className="text-[10px] text-emerald-300">Accepted</span>}
              </div>
            ))}
          </div>
        </section>

        {/* Center: Editor */}
        <form onSubmit={(e) => onSave(e, "Draft")} className="lg:col-span-5 rounded-2xl bg-[#101536] border border-indigo-500/20 p-4 space-y-3 no-print">
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-lg bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-xs font-semibold text-white">Editor</span>
            <input type="number" className="w-32 px-2.5 py-1 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-xs text-right font-semibold text-violet-300" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <input className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F29] border border-indigo-500/25 text-sm font-semibold text-white" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <textarea className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F29] border border-indigo-500/25 text-xs text-slate-200 min-h-[150px]" value={scope} onChange={(e) => setScope(e.target.value)} />
          <textarea className="w-full px-3.5 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/25 text-xs text-slate-200 min-h-[64px]" value={timeline} onChange={(e) => setTimeline(e.target.value)} />
          <div className="flex justify-end gap-2 pt-1">
            <button type="submit" className="px-4 py-2 rounded-xl bg-white/10 text-xs font-semibold text-slate-200">Save Draft</button>
            <button type="button" onClick={(e) => onSave(e as any, "Sent")} className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-xs font-semibold text-white shadow-[0_6px_18px_rgba(109,74,255,0.35)]">
              Send Proposal →
            </button>
          </div>
        </form>

        {/* Right: Styled Cover Preview */}
        <section className="lg:col-span-4 rounded-2xl bg-[#101536] border border-indigo-500/20 p-4">
          <div className="rounded-xl overflow-hidden bg-slate-50 text-slate-900 shadow-lg print-surface">
            <div className="p-5 bg-gradient-to-br from-[#3B26A8] via-[#5E3FF8] to-[#8B5CF6] text-white">
              <div className="text-xs font-bold opacity-85">FreelanceMate AI</div>
              <h3 className="text-lg font-bold mt-1">Project Proposal</h3>
              <p className="text-xs opacity-90">{selectedClient ? selectedClient.name : "Client Presentation"}</p>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="flex justify-between font-bold text-sm border-b border-slate-200 pb-2">
                <span className="truncate">{title}</span>
                <span className="text-violet-700">₹{Number(amount || 0).toLocaleString("en-IN")}</span>
              </div>
              <p className="text-slate-700 whitespace-pre-wrap">{scope}</p>
              <div className="pt-2 border-t border-slate-200 text-slate-600 whitespace-pre-wrap">
                <strong className="text-violet-700 block mb-0.5">Timeline</strong>
                {timeline}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
