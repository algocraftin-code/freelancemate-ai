"use client";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

export default function ProjectsPage() {
  const [projects, setProjects] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [budget, setBudget] = useState("0");
  const [error, setError] = useState("");

  async function load() {
    try {
      setProjects(await apiFetch<any[]>("/api/projects"));
    } catch (e: any) {
      setError(e.message);
    }
  }
  useEffect(() => { load(); }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/api/projects", {
        method: "POST",
        body: JSON.stringify({ name, budget: Number(budget || 0) }),
      });
      setName(""); setBudget("0");
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Projects</h1>
      {error && <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-sm">{error}</div>}
      <form onSubmit={onCreate} className="grid grid-cols-1 md:grid-cols-3 gap-3 p-4 rounded-2xl bg-[#101536] border border-indigo-500/20">
        <input className="px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" placeholder="Project name *" value={name} onChange={(e) => setName(e.target.value)} required />
        <input className="px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" type="number" placeholder="Budget" value={budget} onChange={(e) => setBudget(e.target.value)} />
        <button className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-sm font-semibold">Add Project</button>
      </form>
      <div className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-4">
        {projects.length === 0 ? (
          <p className="text-sm text-slate-400">No projects yet. Create one above.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {projects.map((p) => (
              <li key={p.id} className="py-2.5 flex justify-between text-sm">
                <span><strong>{p.name}</strong> ({p.status})</span>
                <span className="text-violet-300">₹{p.budget}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
