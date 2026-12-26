"use client";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

const COLS = ["Planning", "In Progress", "Review", "Completed"];

export default function ProjectsPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [view, setView] = useState<"board" | "list" | "timeline">("board");
  const [selected, setSelected] = useState<any>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [budget, setBudget] = useState("50000");
  const [dueDate, setDueDate] = useState("");

  async function load() { setProjects(await apiFetch<any[]>("/api/projects")); }
  useEffect(() => { load(); }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    await apiFetch("/api/projects", {
      method: "POST",
      body: JSON.stringify({ name: name.trim(), budget: Number(budget || 0), due_date: dueDate }),
    });
    setName(""); setShowAdd(false);
    await load();
  }

  async function deleteProject(id: number) {
    await apiFetch(`/api/projects/${id}`, { method: "DELETE" });
    setSelected(null);
    await load();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#5E3FF8] to-[#8B5CF6] flex items-center justify-center text-white text-lg">📁</div>
          <div>
            <h1 className="text-xl font-bold text-white">Projects</h1>
            <p className="text-xs text-slate-400">Board, List &amp; Timeline tracking across milestones</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="inline-flex bg-[#101536] border border-indigo-500/20 rounded-xl p-1">
            {(["board", "list", "timeline"] as const).map((v) => (
              <button key={v} onClick={() => setView(v)} className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize ${view === v ? "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white" : "text-slate-300"}`}>
                {v}
              </button>
            ))}
          </div>
          <button onClick={() => setShowAdd((s) => !s)} className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white text-xs font-semibold shadow-[0_6px_18px_rgba(109,74,255,0.35)]">
            + New Project
          </button>
        </div>
      </div>

      {showAdd && (
        <form onSubmit={onCreate} className="rounded-2xl bg-[#101536] border border-indigo-500/25 p-4 grid grid-cols-1 md:grid-cols-4 gap-2.5">
          <input className="px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs" placeholder="Project name *" value={name} onChange={(e) => setName(e.target.value)} required />
          <input className="px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs" type="number" placeholder="Budget (₹)" value={budget} onChange={(e) => setBudget(e.target.value)} />
          <input className="px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-xs" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          <button className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-xs font-semibold text-white">Create Project</button>
        </form>
      )}

      {view === "board" ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {COLS.map((col) => {
            const list = projects.filter((p) => p.status === col);
            return (
              <div key={col} className="rounded-2xl bg-[#0C102B] border border-indigo-500/20 p-3 space-y-2.5 min-h-[300px]">
                <div className="text-xs font-semibold text-slate-200 pb-2 border-b border-white/10">{col} ({list.length})</div>
                {list.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelected(p)}
                    className="w-full text-left p-3.5 rounded-xl bg-gradient-to-b from-[#171E4C] to-[#11163B] border border-indigo-500/20 hover:border-violet-400/50 transition space-y-2"
                  >
                    <div className="text-xs font-semibold text-white">{p.name}</div>
                    <div className="flex justify-between text-[11px] text-slate-400">
                      <span>₹{Number(p.budget || 0).toLocaleString("en-IN")}</span>
                      <span>{p.progress || 0}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-[#5E3FF8] to-emerald-400" style={{ width: `${Math.max(6, p.progress || 0)}%` }} />
                    </div>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      ) : view === "list" ? (
        <div className="rounded-2xl bg-[#101536] border border-indigo-500/20 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-slate-400">
              <tr><th className="p-3">Project</th><th className="p-3">Status</th><th className="p-3">Progress</th><th className="p-3">Budget</th><th className="p-3">Due</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {projects.map((p) => (
                <tr key={p.id} onClick={() => setSelected(p)} className="hover:bg-white/5 cursor-pointer">
                  <td className="p-3 font-semibold text-white">{p.name}</td>
                  <td className="p-3"><span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-200">{p.status}</span></td>
                  <td className="p-3">{p.progress || 0}%</td>
                  <td className="p-3 text-violet-300">₹{Number(p.budget || 0).toLocaleString("en-IN")}</td>
                  <td className="p-3 text-slate-400">{p.due_date || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-4 space-y-2.5">
          {projects.map((p) => (
            <div key={p.id} onClick={() => setSelected(p)} className="flex items-center gap-4 p-3 rounded-xl bg-[#0B0F29] border border-indigo-500/20 cursor-pointer">
              <div className="w-28 text-xs text-slate-400">{p.due_date || "Unscheduled"}</div>
              <div className="flex-1">
                <div className="text-xs font-semibold text-white">{p.name}</div>
                <div className="h-1.5 rounded-full bg-white/10 mt-1.5 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-[#5E3FF8] to-[#38BDF8]" style={{ width: `${Math.max(8, p.progress || 0)}%` }} />
                </div>
              </div>
              <span className="text-xs text-violet-300">{p.status}</span>
            </div>
          ))}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={() => setSelected(null)}>
          <div className="w-full max-w-md h-full bg-[#12173C] border-l border-indigo-500/30 p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center border-b border-white/10 pb-3">
              <h2 className="text-base font-bold text-white">{selected.name}</h2>
              <button onClick={() => setSelected(null)} className="px-3 py-1 rounded-lg bg-white/10 text-xs">Close</button>
            </div>
            <div className="text-xs space-y-2 text-slate-300">
              <div>Status: <strong className="text-violet-300">{selected.status}</strong></div>
              <div>Budget: <strong>₹{Number(selected.budget || 0).toLocaleString("en-IN")}</strong></div>
              <div>Due Date: {selected.due_date || "—"}</div>
              <p className="p-3 rounded-xl bg-[#0B0F29] border border-indigo-500/20">{selected.description || "No description."}</p>
            </div>
            <button onClick={() => deleteProject(selected.id)} className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-semibold">Delete Project</button>
          </div>
        </div>
      )}
    </div>
  );
}
