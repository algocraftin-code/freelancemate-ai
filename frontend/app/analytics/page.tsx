"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

export default function AnalyticsPage() {
  const [range, setRange] = useState<"7D" | "30D" | "3M" | "1Y">("1Y");
  const [data, setData] = useState<any>(null);
  const [clients, setClients] = useState<any[]>([]);

  useEffect(() => {
    Promise.all([apiFetch<any>("/api/analytics"), apiFetch<any[]>("/api/clients")])
      .then(([an, cl]) => { setData(an); setClients(cl); })
      .catch(() => {});
  }, []);

  const topClients = [...clients].sort((a, b) => Number(b.value || 0) - Number(a.value || 0)).slice(0, 4);
  const maxVal = Math.max(...topClients.map((c) => Number(c.value || 0)), 1);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#5E3FF8] to-[#8B5CF6] flex items-center justify-center text-white text-lg">📊</div>
          <div>
            <h1 className="text-xl font-bold text-white">Analytics</h1>
            <p className="text-xs text-slate-400">Earnings, proposal conversion &amp; top clients from PostgreSQL</p>
          </div>
        </div>
        <div className="inline-flex bg-[#101536] border border-indigo-500/20 rounded-xl p-1 gap-1">
          {(["7D", "30D", "3M", "1Y"] as const).map((r) => (
            <button key={r} onClick={() => setRange(r)} className={`px-3 py-1 rounded-lg text-xs font-semibold ${range === r ? "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white" : "text-slate-300"}`}>
              {r}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <Link href="/invoices" className="rounded-2xl p-4 bg-gradient-to-br from-[#2D1B69] to-[#13143C] border border-violet-500/35">
              <div className="text-xs text-slate-300">Total Revenue ({range})</div>
              <div className="text-2xl font-bold text-white mt-1">₹{Number(data?.total_collected || 0).toLocaleString("en-IN")}</div>
            </Link>
            <Link href="/proposals" className="rounded-2xl p-4 bg-gradient-to-br from-[#13285E] to-[#0D1536] border border-blue-500/35">
              <div className="text-xs text-slate-300">Conversion Rate</div>
              <div className="text-2xl font-bold text-white mt-1">{data?.proposal_conversion ?? 0}%</div>
            </Link>
            <Link href="/projects" className="rounded-2xl p-4 bg-gradient-to-br from-[#0D3A3A] to-[#0C1B2F] border border-emerald-500/30">
              <div className="text-xs text-slate-300">Active Projects</div>
              <div className="text-2xl font-bold text-white mt-1">{data?.total_projects ?? 0}</div>
            </Link>
          </div>

          <div className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-5">
            <h2 className="text-sm font-semibold text-white mb-3">Revenue Trend ({range})</h2>
            <svg viewBox="0 0 640 170" className="w-full h-44" preserveAspectRatio="none">
              <defs>
                <linearGradient id="anGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7C4DFF" stopOpacity="0.45"/>
                  <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.02"/>
                </linearGradient>
              </defs>
              <path d="M 20 135 C 140 110, 240 120, 350 85 C 460 55, 540 60, 620 25 L 620 155 L 20 155 Z" fill="url(#anGrad)"/>
              <path d="M 20 135 C 140 110, 240 120, 350 85 C 460 55, 540 60, 620 25" fill="none" stroke="#8B5CF6" strokeWidth="3" strokeLinecap="round"/>
            </svg>
          </div>
        </div>

        <aside className="lg:col-span-4 rounded-2xl bg-[#101536] border border-indigo-500/20 p-4 space-y-3">
          <h2 className="text-sm font-semibold text-white">Top Clients</h2>
          {topClients.map((c) => {
            const pct = Math.round((Number(c.value || 0) / maxVal) * 100);
            return (
              <Link key={c.id} href="/clients" className="block space-y-1.5 p-2 rounded-xl hover:bg-white/5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-white">{c.name}</span>
                  <span className="text-violet-300">₹{Number(c.value || 0).toLocaleString("en-IN")}</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-[#5E3FF8] to-[#38BDF8]" style={{ width: `${pct}%` }} />
                </div>
              </Link>
            );
          })}
        </aside>
      </div>
    </div>
  );
}
