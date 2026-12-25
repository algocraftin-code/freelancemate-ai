"use client";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

export default function EstimatorPage() {
  const [estimates, setEstimates] = useState<any[]>([]);
  const [title, setTitle] = useState("");
  const [requirements, setRequirements] = useState("");
  const [rate, setRate] = useState("1500");
  const [buffer, setBuffer] = useState("20");

  async function load() { setEstimates(await apiFetch<any[]>("/api/estimates")); }
  useEffect(() => { load(); }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    await apiFetch("/api/estimates", {
      method: "POST",
      body: JSON.stringify({ title, requirements, hourly_rate: Number(rate || 1500), buffer_percent: Number(buffer || 20) }),
    });
    setTitle(""); setRequirements("");
    await load();
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Project Estimator</h1>
      <form onSubmit={onCreate} className="space-y-3 p-4 rounded-2xl bg-[#101536] border border-indigo-500/20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input className="px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" placeholder="Estimate title *" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <input className="px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" type="number" placeholder="Hourly rate" value={rate} onChange={(e) => setRate(e.target.value)} />
          <input className="px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" type="number" placeholder="Buffer %" value={buffer} onChange={(e) => setBuffer(e.target.value)} />
        </div>
        <textarea className="w-full px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" placeholder="Paste requirements to auto-break into tasks..." value={requirements} onChange={(e) => setRequirements(e.target.value)} required />
        <button className="px-4 py-2 rounded-lg bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-sm font-semibold">Generate Estimate</button>
      </form>
      <div className="space-y-3">
        {estimates.map((e) => (
          <div key={e.id} className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20">
            <div className="flex justify-between font-semibold">
              <span>{e.title}</span>
              <span className="text-violet-300">₹{e.total_estimated}</span>
            </div>
            <ul className="mt-2 text-xs text-slate-300 space-y-1">
              {(e.items || []).map((it: any, idx: number) => (
                <li key={idx}>• {it.task_name} — {it.hours} hrs @ ₹{it.rate}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
