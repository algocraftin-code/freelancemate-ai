"use client";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

export default function ClientsPage() {
  const [clients, setClients] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [value, setValue] = useState("0");
  const [error, setError] = useState("");

  async function load() {
    try {
      setClients(await apiFetch<any[]>("/api/clients"));
    } catch (e: any) {
      setError(e.message);
    }
  }
  useEffect(() => { load(); }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await apiFetch("/api/clients", {
        method: "POST",
        body: JSON.stringify({ name, company, value: Number(value || 0) }),
      });
      setName(""); setCompany(""); setValue("0");
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Clients CRM</h1>
      {error && <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-rose-200 text-sm">{error}</div>}
      <form onSubmit={onCreate} className="grid grid-cols-1 md:grid-cols-4 gap-3 p-4 rounded-2xl bg-[#101536] border border-indigo-500/20">
        <input className="px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" placeholder="Client name *" value={name} onChange={(e) => setName(e.target.value)} required />
        <input className="px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} />
        <input className="px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" type="number" placeholder="Value" value={value} onChange={(e) => setValue(e.target.value)} />
        <button className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-sm font-semibold">Add Client</button>
      </form>
      <div className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-4">
        {clients.length === 0 ? (
          <p className="text-sm text-slate-400">No clients yet. Add your first client above.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {clients.map((c) => (
              <li key={c.id} className="py-2.5 flex justify-between text-sm">
                <span><strong>{c.name}</strong> {c.company ? `• ${c.company}` : ""}</span>
                <span className="text-violet-300">₹{c.value}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
