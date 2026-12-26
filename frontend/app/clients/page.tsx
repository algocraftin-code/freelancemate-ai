"use client";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

const STAGES = ["New", "Contacted", "Meeting", "Proposal", "Won", "Lost"];

export default function ClientsPage() {
  const [clients, setClients] = useState<any[]>([]);
  const [view, setView] = useState<"pipeline" | "list">("pipeline");
  const [selected, setSelected] = useState<any>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [value, setValue] = useState("45000");

  async function load() { setClients(await apiFetch<any[]>("/api/clients")); }
  useEffect(() => { load(); }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    await apiFetch("/api/clients", {
      method: "POST",
      body: JSON.stringify({ name: name.trim(), company, email, value: Number(value || 0) }),
    });
    setName(""); setCompany(""); setEmail(""); setShowAdd(false);
    await load();
  }

  async function updateStage(id: number, stage: string) {
    const updated = await apiFetch<any>(`/api/clients/${id}`, { method: "PATCH", body: JSON.stringify({ stage }) });
    setSelected(updated);
    await load();
  }

  async function deleteClient(id: number) {
    await apiFetch(`/api/clients/${id}`, { method: "DELETE" });
    setSelected(null);
    await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#5E3FF8] to-[#8B5CF6] flex items-center justify-center text-white text-lg">👥</div>
          <div>
            <h1 className="text-xl font-bold text-white">Clients (CRM)</h1>
            <p className="text-xs text-slate-400">Lead pipeline, contact details &amp; follow-up tracking</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="inline-flex bg-[#101536] border border-indigo-500/20 rounded-xl p-1">
            <button onClick={() => setView("pipeline")} className={`px-3 py-1 rounded-lg text-xs font-semibold ${view === "pipeline" ? "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white" : "text-slate-300"}`}>Pipeline</button>
            <button onClick={() => setView("list")} className={`px-3 py-1 rounded-lg text-xs font-semibold ${view === "list" ? "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white" : "text-slate-300"}`}>List</button>
          </div>
          <button onClick={() => setShowAdd((s) => !s)} className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white text-xs font-semibold shadow-[0_6px_18px_rgba(109,74,255,0.35)]">
            + Add Client
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={onCreate} className="rounded-2xl bg-[#101536] border border-indigo-500/25 p-4 grid grid-cols-1 md:grid-cols-5 gap-2.5">
          <input className="px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs" placeholder="Client name *" value={name} onChange={(e) => setName(e.target.value)} required />
          <input className="px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs" placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} />
          <input className="px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs" type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs" type="number" placeholder="Value (₹)" value={value} onChange={(e) => setValue(e.target.value)} />
          <button className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-xs font-semibold text-white">Save Client</button>
        </form>
      )}

      {view === "pipeline" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {STAGES.map((stage) => {
            const list = clients.filter((c) => c.stage === stage);
            return (
              <div key={stage} className="rounded-2xl bg-[#0C102B] border border-indigo-500/20 p-3 space-y-2.5 min-h-[300px]">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-200 pb-2 border-b border-white/10">
                  <span>{stage} ({list.length})</span>
                </div>
                {list.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setSelected(c)}
                    className="w-full text-left p-3 rounded-xl bg-gradient-to-b from-[#171E4C] to-[#11163B] border border-indigo-500/20 hover:border-violet-400/50 transition space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-7 h-7 rounded-full bg-violet-500/25 text-violet-200 text-[11px] font-bold flex items-center justify-center shrink-0">
                        {c.name.slice(0, 2).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{c.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">{c.company || "Independent"}</div>
                      </div>
                    </div>
                    <div className="text-[11px] font-semibold text-violet-300">₹{Number(c.value || 0).toLocaleString("en-IN")}</div>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl bg-[#101536] border border-indigo-500/20 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-slate-400">
              <tr><th className="p-3">Client</th><th className="p-3">Company</th><th className="p-3">Stage</th><th className="p-3">Value</th><th className="p-3">Follow-up</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {clients.map((c) => (
                <tr key={c.id} onClick={() => setSelected(c)} className="hover:bg-white/5 cursor-pointer">
                  <td className="p-3 font-semibold text-white">{c.name}</td>
                  <td className="p-3 text-slate-300">{c.company || "—"}</td>
                  <td className="p-3"><span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-200">{c.stage}</span></td>
                  <td className="p-3 text-violet-300 font-semibold">₹{Number(c.value || 0).toLocaleString("en-IN")}</td>
                  <td className="p-3 text-slate-400">{c.next_followup || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={() => setSelected(null)}>
          <div className="w-full max-w-md h-full bg-[#12173C] border-l border-indigo-500/30 p-5 space-y-4 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <div>
                <h2 className="text-base font-bold text-white">{selected.name}</h2>
                <p className="text-xs text-slate-400">{selected.company || "Independent"} • {selected.email || "No email"}</p>
              </div>
              <button onClick={() => setSelected(null)} className="px-3 py-1 rounded-lg bg-white/10 text-xs">Close</button>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block text-slate-300">Pipeline Stage</label>
              <select className="w-full px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/25" value={selected.stage} onChange={(e) => updateStage(selected.id, e.target.value)}>
                {STAGES.map((s) => <option key={s}>{s}</option>)}
              </select>
              <div className="p-3 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-slate-300">{selected.notes || "No notes added."}</div>
              <button onClick={() => deleteClient(selected.id)} className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 font-semibold">Delete Client</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
