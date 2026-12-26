"use client";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

type Thread = { id: string; title: string; mode: string; messages: { role: string; content: string }[] };

const MODES = ["General", "Proposal", "Technical", "Meeting Notes"];
const QUICK_ACTIONS = [
  { label: "Draft Proposal", mode: "Proposal", text: "Draft a client proposal for a modern web app with FastAPI + Razorpay integration." },
  { label: "Project Estimate", mode: "General", text: "Give a realistic task-wise hour estimate and buffer for a 2-week client project." },
  { label: "Meeting Summary", mode: "Meeting Notes", text: "Create a crisp meeting summary with requirements and action items." },
  { label: "Explain Code", mode: "Technical", text: "Explain best practices for verifying webhook HMAC signatures in Python." },
  { label: "Business Tips", mode: "General", text: "Give 3 practical tips to handle a client asking for a discount without lowering my hourly rate." },
];

export default function AiChatPage() {
  const [threads, setThreads] = useState<Thread[]>([]);
  const [activeId, setActiveId] = useState("");
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState("General");
  const [input, setInput] = useState("");
  const [showQuick, setShowQuick] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      const saved = localStorage.getItem("fm_chat_threads");
      if (saved) {
        const parsed = JSON.parse(saved) as Thread[];
        if (parsed.length) { setThreads(parsed); setActiveId(parsed[0].id); setMode(parsed[0].mode || "General"); return; }
      }
    } catch { /* ignore */ }
    const init: Thread = { id: String(Date.now()), title: "Proposal for Design...", mode: "General", messages: [] };
    setThreads([init]);
    setActiveId(init.id);
  }, []);

  useEffect(() => {
    if (threads.length) {
      try { localStorage.setItem("fm_chat_threads", JSON.stringify(threads)); } catch { /* ignore */ }
    }
  }, [threads]);

  const active = threads.find((t) => t.id === activeId) || threads[0];
  const visibleThreads = search.trim() ? threads.filter((t) => t.title.toLowerCase().includes(search.toLowerCase())) : threads;

  function newChat() {
    const t: Thread = { id: String(Date.now()), title: "New Conversation", mode, messages: [] };
    setThreads([t, ...threads]);
    setActiveId(t.id);
  }

  async function sendText(text: string, modeOverride?: string) {
    const clean = text.trim();
    if (!clean || loading || !active) return;
    const useMode = modeOverride || mode;
    setError("");
    setLoading(true);
    setInput("");
    setThreads((prev) =>
      prev.map((t) =>
        t.id === active.id
          ? { ...t, title: t.messages.length === 0 ? clean.slice(0, 36) : t.title, mode: useMode, messages: [...t.messages, { role: "user", content: clean }] }
          : t
      )
    );
    try {
      const res = await apiFetch<{ reply: string }>("/api/chat", {
        method: "POST",
        body: JSON.stringify({ message: clean, mode: useMode }),
      });
      setThreads((prev) =>
        prev.map((t) => (t.id === active.id ? { ...t, messages: [...t.messages, { role: "assistant", content: res.reply }] } : t))
      );
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#5E3FF8] to-[#8B5CF6] flex items-center justify-center text-white text-lg shadow-[0_6px_20px_rgba(109,74,255,0.4)]">💬</div>
          <div>
            <h1 className="text-xl font-bold text-white">AI Chat</h1>
            <p className="text-xs text-slate-400">Local Ollama (llama3.2:1b) assistant with modes &amp; quick actions</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex bg-[#101536] border border-indigo-500/20 rounded-xl p-1 gap-1">
            {MODES.map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition ${
                  mode === m ? "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white shadow" : "text-slate-300 hover:text-white"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <button onClick={() => setShowQuick((s) => !s)} className="px-3 py-2 rounded-xl bg-[#101536] border border-indigo-500/20 text-xs text-slate-300 hover:border-violet-500/40">
            {showQuick ? "Hide Actions" : "Quick Actions"}
          </button>
        </div>
      </div>

      <div className={`grid grid-cols-1 gap-4 h-[calc(100vh-190px)] min-h-[520px] ${showQuick ? "lg:grid-cols-[240px_1fr_230px]" : "lg:grid-cols-[240px_1fr]"}`}>
        {/* Left: Recent Chats */}
        <aside className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-3.5 flex flex-col gap-2.5 min-h-0">
          <div className="text-xs font-semibold text-slate-300">Recent Chats</div>
          <button onClick={newChat} className="w-full py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white text-xs font-semibold shadow-[0_6px_18px_rgba(109,74,255,0.35)]">
            + New Chat
          </button>
          <input
            className="w-full px-3 py-1.5 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-xs text-slate-200 outline-none"
            placeholder="Search chats..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="flex-1 overflow-y-auto space-y-1">
            {visibleThreads.map((t) => (
              <button
                key={t.id}
                onClick={() => { setActiveId(t.id); setMode(t.mode || "General"); }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs truncate transition ${
                  active?.id === t.id ? "bg-violet-600/25 border border-violet-500/40 text-white font-medium" : "text-slate-400 hover:bg-white/5"
                }`}
              >
                {t.title}
              </button>
            ))}
          </div>
        </aside>

        {/* Center: Conversation */}
        <section className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-4 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto space-y-3 pr-1">
            {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs">{error}</div>}
            {(active?.messages || []).length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-2">
                <img src="/ai-robot.jpg" alt="AI Chat" className="w-16 h-16 rounded-2xl object-cover border border-blue-400/30" />
                <div className="text-sm font-semibold text-white">Start a conversation in {mode} mode</div>
                <p className="text-xs text-slate-400 max-w-sm">Powered by your local Ollama model (llama3.2:1b). Pick a quick action on the right or type below.</p>
              </div>
            ) : (
              (active?.messages || []).map((m, i) => (
                <div key={i} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                  <div className={`max-w-[82%] p-3.5 rounded-2xl text-sm whitespace-pre-wrap ${
                    m.role === "user"
                      ? "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white shadow-[0_6px_18px_rgba(109,74,255,0.3)]"
                      : "bg-[#0B0F29] border border-indigo-500/20 text-slate-100"
                  }`}>
                    {m.content}
                  </div>
                  {m.role === "assistant" && (
                    <button onClick={() => navigator.clipboard?.writeText(m.content)} className="mt-1 text-[11px] text-slate-400 hover:text-violet-300 px-1">
                      📋 Copy
                    </button>
                  )}
                </div>
              ))
            )}
            {loading && <div className="text-xs text-violet-300 animate-pulse">Thinking with llama3.2:1b...</div>}
          </div>

          <form onSubmit={(e: FormEvent) => { e.preventDefault(); sendText(input); }} className="flex gap-2 mt-3 pt-3 border-t border-white/10">
            <input
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#0B0F29] border border-indigo-500/25 text-sm text-white outline-none focus:border-violet-500"
              placeholder="Type your message..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
            />
            <button disabled={loading || !input.trim()} className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white text-sm font-semibold shadow-[0_6px_18px_rgba(109,74,255,0.35)] disabled:opacity-50">
              ➤
            </button>
          </form>
        </section>

        {/* Right: Quick Actions */}
        {showQuick && (
          <aside className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-3.5 space-y-2.5">
            <div className="text-xs font-semibold text-white">Quick Actions</div>
            {QUICK_ACTIONS.map((qa) => (
              <button
                key={qa.label}
                onClick={() => { setMode(qa.mode); sendText(qa.text, qa.mode); }}
                className="w-full text-left px-3 py-2.5 rounded-xl bg-[#0B0F29] hover:bg-violet-600/25 border border-indigo-500/20 text-xs font-medium text-slate-200 transition"
              >
                {qa.label}
              </button>
            ))}
          </aside>
        )}
      </div>
    </div>
  );
}
