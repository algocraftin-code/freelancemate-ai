"use client";
import Link from "next/link";
import { useState } from "react";

export function Topbar() {
  const [query, setQuery] = useState("");
  return (
    <header className="sticky top-0 z-30 h-[66px] px-6 flex items-center justify-between gap-4 bg-[#0B0F27]/85 backdrop-blur-md border-b border-indigo-500/20">
      <div className="flex items-center gap-3 flex-1 max-w-md bg-[#0E1330] border border-indigo-500/20 rounded-xl px-3 py-2">
        <span className="text-slate-400 text-sm">🔍</span>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search everything..."
          className="bg-transparent outline-none text-sm text-slate-100 placeholder:text-slate-500 flex-1"
        />
        <span className="text-[11px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">⌘ K</span>
      </div>
      <div className="flex items-center gap-2.5">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#22c55e]" />
          Online
        </div>
        <Link href="/invoices" className="relative w-9 h-9 rounded-xl bg-white/5 border border-indigo-500/20 flex items-center justify-center text-slate-300 hover:border-violet-400/50">
          🔔
          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">3</span>
        </Link>
        <Link href="/settings" className="w-9 h-9 rounded-xl bg-white/5 border border-indigo-500/20 flex items-center justify-center text-slate-300 hover:border-violet-400/50">
          ☀️
        </Link>
      </div>
    </header>
  );
}
