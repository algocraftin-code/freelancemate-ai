"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

function buildChartPath(points: { label: string; cumulative: number }[]) {
  const pts = points.length > 0 ? points : [{ label: "Now", cumulative: 0 }];
  const vals = pts.map((p) => Number(p.cumulative || 0));
  const maxVal = Math.max(...vals, 1000);
  const W = 660, H = 165, padL = 30, padR = 20, padT = 20, padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const coords = pts.map((p, i) => {
    const x = pts.length === 1 ? padL + plotW / 2 : padL + (i / (pts.length - 1)) * plotW;
    const y = padT + plotH - (Number(p.cumulative || 0) / maxVal) * plotH;
    return { x, y, label: p.label, val: Number(p.cumulative || 0) };
  });
  const line = coords.map((c, i) => `${i === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const area = coords.length > 1
    ? `${line} L${coords[coords.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`
    : "";
  return { coords, line, area };
}

export default function DashboardPage() {
  const [health, setHealth] = useState<any>(null);
  const [dash, setDash] = useState<any>(null);
  const [range, setRange] = useState<"7D" | "30D" | "3M" | "1Y">("3M");
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([apiFetch("/health"), apiFetch(`/api/dashboard?range=${range}`)])
      .then(([h, d]) => {
        setHealth(h);
        setDash(d);
      })
      .catch((e) => setError(e.message));
  }, [range]);

  const k = dash?.kpis || { total_clients: 0, active_projects: 0, collected_earnings: 0, outstanding: 0 };
  const projects = dash?.projects || [];
  const upcoming = dash?.upcoming || [];
  const chart = buildChartPath(dash?.earnings?.points || []);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_305px] gap-5 items-start">
      <div className="space-y-4 min-w-0">
        {/* Hero Banner */}
        <div className="rounded-2xl px-6 py-5 bg-gradient-to-r from-[#1B1750] via-[#2A1E72] to-[#4C2BD9] border border-violet-400/35 shadow-xl flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <span className="text-3xl">👋</span>
            <div>
              <h1 className="text-2xl font-bold text-white tracking-tight">Good Morning, Rohit!</h1>
              <p className="text-sm text-indigo-100/85 mt-0.5">
                Live PostgreSQL workspace • Ollama ({health?.default_model || "llama3.2:1b"})
                {dash?.has_demo_data && (
                  <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[11px] font-semibold">
                    Demo Data
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="w-14 h-14 rounded-full bg-white/10 flex items-center justify-center text-3xl shrink-0">🎯</div>
        </div>

        {error && (
          <div className="rounded-xl p-3.5 bg-rose-950/60 border border-rose-500/40 text-rose-200 text-xs">
            Backend unreachable: {error}
          </div>
        )}

        {/* 4 Glowing KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <Link href="/clients" className="rounded-2xl p-4 bg-gradient-to-br from-[#13285E] to-[#0D1536] border border-blue-500/35 hover:border-blue-400/60 transition flex flex-col justify-between min-h-[118px]">
            <div className="w-8 h-8 rounded-lg bg-blue-500/25 text-blue-300 flex items-center justify-center text-sm">👥</div>
            <div className="text-xs text-slate-300 mt-2">Total Clients</div>
            <div className="flex items-end justify-between mt-1">
              <span className="text-2xl font-bold text-white">{k.total_clients}</span>
              <svg className="w-14 h-6" viewBox="0 0 60 24"><path d="M2 20 L14 14 L26 16 L38 9 L50 11 L58 4" fill="none" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round"/></svg>
            </div>
          </Link>

          <Link href="/projects" className="rounded-2xl p-4 bg-gradient-to-br from-[#0D3A3A] to-[#0C1B2F] border border-emerald-500/30 hover:border-emerald-400/60 transition flex flex-col justify-between min-h-[118px]">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/25 text-emerald-300 flex items-center justify-center text-sm">💼</div>
            <div className="text-xs text-slate-300 mt-2">Active Projects</div>
            <div className="flex items-end justify-between mt-1">
              <span className="text-2xl font-bold text-white">{k.active_projects}</span>
              <svg className="w-14 h-6" viewBox="0 0 60 24"><path d="M2 19 L14 16 L28 18 L40 10 L50 12 L58 5" fill="none" stroke="#22C55E" strokeWidth="2.2" strokeLinecap="round"/></svg>
            </div>
          </Link>

          <Link href="/invoices" className="rounded-2xl p-4 bg-gradient-to-br from-[#2D1B69] to-[#13143C] border border-violet-500/40 hover:border-violet-400/60 transition flex flex-col justify-between min-h-[118px]">
            <div className="w-8 h-8 rounded-lg bg-violet-500/25 text-violet-300 flex items-center justify-center text-sm">₹</div>
            <div className="text-xs text-slate-300 mt-2">Collected Earnings</div>
            <div className="flex items-end justify-between mt-1">
              <span className="text-xl font-bold text-white">₹{Number(k.collected_earnings || 0).toLocaleString("en-IN")}</span>
              <svg className="w-14 h-6" viewBox="0 0 60 24"><path d="M2 20 L16 15 L28 13 L42 8 L58 3" fill="none" stroke="#A855F7" strokeWidth="2.2" strokeLinecap="round"/></svg>
            </div>
          </Link>

          <div className="rounded-2xl p-4 bg-gradient-to-br from-[#3C2918] to-[#1B152C] border border-amber-500/35 flex flex-col justify-between min-h-[118px]">
            <div className="w-8 h-8 rounded-lg bg-amber-500/25 text-amber-300 flex items-center justify-center text-sm">🤖</div>
            <div className="text-xs text-slate-300 mt-2">AI &amp; Whisper</div>
            <div className="flex items-end justify-between mt-1">
              <span className="text-xs font-bold text-amber-200">
                {health?.ollama?.connected ? "Ollama On" : "Ollama Off"} • {health?.whisper?.installed ? "Mic Ready" : "Manual"}
              </span>
            </div>
          </div>
        </div>

        {/* Real Dynamic Earnings Overview Chart */}
        <div className="rounded-2xl p-5 bg-[#101536] border border-indigo-500/20">
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <div className="flex items-center gap-2.5">
              <span className="text-violet-400">📊</span>
              <h2 className="font-semibold text-white">Earnings Overview</h2>
              <span className="px-2.5 py-0.5 rounded-full bg-violet-500/20 border border-violet-500/35 text-xs text-violet-200">
                ₹{Number(k.collected_earnings || 0).toLocaleString("en-IN")}
              </span>
            </div>
            <div className="inline-flex bg-[#0A0E26] border border-indigo-500/20 rounded-lg p-0.5">
              {(["7D", "30D", "3M", "1Y"] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRange(r)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition ${
                    range === r ? "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white" : "text-slate-400 hover:text-white"
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
          <div className="relative h-48 w-full">
            <svg viewBox="0 0 660 165" className="w-full h-full overflow-visible" preserveAspectRatio="none">
              <defs>
                <linearGradient id="nxLine" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#38BDF8"/>
                  <stop offset="50%" stopColor="#6366F1"/>
                  <stop offset="100%" stopColor="#A855F7"/>
                </linearGradient>
                <linearGradient id="nxFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#7C4DFF" stopOpacity="0.48"/>
                  <stop offset="100%" stopColor="#3B82F6" stopOpacity="0.02"/>
                </linearGradient>
              </defs>
              <line x1="30" y1="25" x2="640" y2="25" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4"/>
              <line x1="30" y1="80" x2="640" y2="80" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4"/>
              <line x1="30" y1="135" x2="640" y2="135" stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4"/>
              {chart.area && <path d={chart.area} fill="url(#nxFill)"/>}
              {chart.line && <path d={chart.line} fill="none" stroke="url(#nxLine)" strokeWidth="3" strokeLinecap="round"/>}
              {chart.coords.map((c, idx) => (
                <g key={idx}>
                  <circle cx={c.x} cy={c.y} r="4.5" fill="#fff" stroke="#8B5CF6" strokeWidth="2.5"/>
                  <text x={c.x} y="158" textAnchor="middle" fill="#8E9BC7" fontSize="10">{c.label}</text>
                </g>
              ))}
            </svg>
          </div>
        </div>

        {/* Bottom 2 Columns */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl p-5 bg-[#101536] border border-indigo-500/20">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold text-white">My Projects</h2>
              <Link href="/projects" className="text-xs text-violet-300 hover:underline">View All →</Link>
            </div>
            {projects.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">No projects yet. Create one in Projects or convert a Proposal.</p>
            ) : (
              <div className="space-y-3">
                {projects.slice(0, 3).map((p: any) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-1.5 border-b border-white/5 last:border-0">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{p.name}</div>
                      <div className="text-xs text-slate-400">{p.status}{p.due_date ? ` • Due ${p.due_date}` : ""}</div>
                    </div>
                    <div className="flex items-center gap-2 w-28 shrink-0">
                      <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-emerald-400 rounded-full" style={{ width: `${p.progress || 0}%` }} />
                      </div>
                      <span className="text-xs text-slate-300">{p.progress || 0}%</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl p-5 bg-[#101536] border border-indigo-500/20">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-semibold text-white">Upcoming Schedule</h2>
              <Link href="/meetings" className="text-xs text-violet-300 hover:underline">Open Meetings →</Link>
            </div>
            {upcoming.length === 0 ? (
              <p className="text-sm text-slate-400 py-4">No upcoming meetings or deadlines yet.</p>
            ) : (
              <div className="space-y-3">
                {upcoming.map((u: any, idx: number) => (
                  <div key={idx} className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate">{u.title}</div>
                      <div className="text-xs text-slate-400 truncate">{u.subtitle}</div>
                    </div>
                    <Link href={u.route} className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-xs font-semibold text-white shrink-0">
                      {u.action}
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Right Rail */}
      <aside className="space-y-4">
        <div className="rounded-2xl p-5 bg-gradient-to-b from-[#151B46] to-[#0E1333] border border-indigo-400/25 space-y-3.5">
          <div className="flex items-center gap-3">
            <img src="/ai-robot.jpg" alt="FreelanceMate AI" className="w-16 h-16 rounded-2xl object-cover border border-blue-400/35 shadow-[0_0_24px_rgba(99,68,255,0.35)]" />
            <div>
              <div className="font-bold text-white">FreelanceMate AI</div>
              <div className="text-xs text-slate-400">Your Personal Assistant</div>
              <div className="text-xs text-emerald-400 mt-1 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                {health?.ollama?.connected ? "Ollama Online" : "Ready"}
              </div>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white/5 border border-indigo-500/20 text-xs text-slate-200">
            Hello Rohit! 👋<br />How can I help you today?
          </div>
          <div className="space-y-2">
            <Link href="/meetings" className="block px-3 py-2 rounded-xl bg-white/5 hover:bg-violet-600/25 border border-indigo-500/20 text-xs font-medium">📅 Open AI Meeting</Link>
            <Link href="/proposals" className="block px-3 py-2 rounded-xl bg-white/5 hover:bg-violet-600/25 border border-indigo-500/20 text-xs font-medium">✈️ Generate a proposal</Link>
            <Link href="/technical-assistant" className="block px-3 py-2 rounded-xl bg-white/5 hover:bg-violet-600/25 border border-indigo-500/20 text-xs font-medium">&lt;/&gt; Explain this code</Link>
            <Link href="/ai-chat" className="block px-3 py-2 rounded-xl bg-white/5 hover:bg-violet-600/25 border border-indigo-500/20 text-xs font-medium">💬 Chat with llama3.2:1b</Link>
          </div>
        </div>

        <div className="rounded-2xl p-4 bg-[#101536] border border-indigo-500/20">
          <h2 className="font-semibold text-white text-sm mb-3">Quick Actions</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <Link href="/meetings" className="p-3 rounded-xl bg-violet-600/25 border border-white/10 text-xs font-semibold hover:border-violet-400/50">🎥 Start Meeting</Link>
            <Link href="/proposals" className="p-3 rounded-xl bg-emerald-600/20 border border-white/10 text-xs font-semibold hover:border-emerald-400/50">➕ New Proposal</Link>
            <Link href="/clients" className="p-3 rounded-xl bg-blue-600/20 border border-white/10 text-xs font-semibold hover:border-blue-400/50">👥 Add Client</Link>
            <Link href="/estimator" className="p-3 rounded-xl bg-amber-600/20 border border-white/10 text-xs font-semibold hover:border-amber-400/50">🧮 Estimate Project</Link>
          </div>
        </div>
      </aside>
    </div>
  );
}
