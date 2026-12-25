"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

export default function AnalyticsPage() {
  const [data, setData] = useState<any>(null);
  useEffect(() => { apiFetch("/api/analytics").then(setData).catch(() => {}); }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">Analytics</h1>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20"><div className="text-xs text-slate-400">Collected</div><div className="text-2xl font-bold mt-1">₹{data?.total_collected ?? 0}</div></div>
        <div className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20"><div className="text-xs text-slate-400">Outstanding</div><div className="text-2xl font-bold mt-1">₹{data?.outstanding ?? 0}</div></div>
        <div className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20"><div className="text-xs text-slate-400">Conversion</div><div className="text-2xl font-bold mt-1">{data?.proposal_conversion ?? 0}%</div></div>
        <div className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20"><div className="text-xs text-slate-400">Projects</div><div className="text-2xl font-bold mt-1">{data?.total_projects ?? 0}</div></div>
      </div>
    </div>
  );
}
