"use client";
import { useEffect, useState } from "react";
import { apiFetch, getStoredUser } from "../../services/api";

export default function SettingsPage() {
  const [tab, setTab] = useState<"profile" | "ai" | "audio" | "data">("profile");
  const [health, setHealth] = useState<any>(null);
  const [user, setUser] = useState<any>(null);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    setUser(getStoredUser());
    apiFetch("/health").then(setHealth).catch(() => {});
  }, []);

  async function clearDemo() {
    await apiFetch("/api/data/clear-demo", { method: "POST" });
    setMsg("Demo clients & projects cleared from PostgreSQL!");
  }

  const skills = ["Web Development", "AI Integration", "Python", "FastAPI", "Next.js", "PostgreSQL"];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#5E3FF8] to-[#8B5CF6] flex items-center justify-center text-white text-lg">⚙️</div>
        <div>
          <h1 className="text-xl font-bold text-white">Settings</h1>
          <p className="text-xs text-slate-400">Profile, Ollama AI, Audio &amp; PostgreSQL workspace settings</p>
        </div>
      </div>

      {msg && <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-xs">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-4 items-start">
        <aside className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-2.5 space-y-1">
          {[
            ["profile", "👤 Profile"],
            ["ai", "🤖 AI Settings"],
            ["audio", "🎙️ Audio"],
            ["data", "💾 Data"],
          ].map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id as any)}
              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-semibold transition ${
                tab === id ? "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white" : "text-slate-300 hover:bg-white/5"
              }`}
            >
              {label}
            </button>
          ))}
        </aside>

        <section className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-5 space-y-4">
          {tab === "profile" && (
            <>
              <h2 className="text-sm font-semibold text-white">Profile Settings</h2>
              <div className="flex items-center justify-between flex-wrap gap-3 p-4 rounded-xl bg-[#0B0F29] border border-indigo-500/20">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center font-bold text-white">
                    {(user?.name || "Rohit Sharma").slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="text-sm font-bold text-white">{user?.name || "Rohit Sharma"}</div>
                    <div className="text-xs text-slate-400">{user?.email || "rohit@freelancemate.local"}</div>
                  </div>
                </div>
                <span className="px-3 py-1 rounded-lg bg-violet-600/25 border border-violet-500/35 text-xs text-violet-200">Verified Freelancer</span>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">Skills</div>
                <div className="flex flex-wrap gap-2">
                  {skills.map((s) => (
                    <span key={s} className="px-3 py-1 rounded-lg bg-[#0B0F29] border border-indigo-500/25 text-xs text-slate-200">{s}</span>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === "ai" && (
            <div className="space-y-2 text-xs text-slate-300">
              <h2 className="text-sm font-semibold text-white">Local AI (Ollama)</h2>
              <div>Status: <strong className="text-emerald-300">{health?.ollama?.connected ? "Connected" : "Offline"}</strong></div>
              <div>Default Model: <strong className="text-violet-300">{health?.default_model || "llama3.2:1b"}</strong></div>
              <div>Available Models: {(health?.ollama?.available_models || []).join(", ") || "None"}</div>
            </div>
          )}

          {tab === "audio" && (
            <div className="space-y-2 text-xs text-slate-300">
              <h2 className="text-sm font-semibold text-white">Audio &amp; Speech</h2>
              <div>Text-to-Speech: <strong className="text-emerald-300">macOS say (Rishi / Samantha / Daniel / Lekha)</strong></div>
              <div>Speech-to-Text (faster-whisper): <strong className="text-emerald-300">{health?.whisper?.installed ? `Ready (${health.whisper.model})` : "Not Installed"}</strong></div>
            </div>
          )}

          {tab === "data" && (
            <div className="space-y-3 text-xs text-slate-300">
              <h2 className="text-sm font-semibold text-white">Database &amp; Storage</h2>
              <div>Active Engine: <strong className="text-emerald-300">{health?.database || "postgresql"}</strong></div>
              <div>Connection: <code className="text-violet-300">postgresql+psycopg://127.0.0.1:5432/freelancemate</code></div>
              <button onClick={clearDemo} className="px-4 py-2 rounded-xl bg-rose-500/20 border border-rose-500/40 text-rose-200 font-semibold">
                Clear Sample Demo Data
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
