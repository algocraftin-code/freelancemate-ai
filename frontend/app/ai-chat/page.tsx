"use client";
import { FormEvent, useState } from "react";
import { apiFetch } from "../../services/api";

export default function AiChatPage() {
  const [message, setMessage] = useState("");
  const [mode, setMode] = useState("General");
  const [messages, setMessages] = useState<{ role: string; content: string }[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSend(e: FormEvent) {
    e.preventDefault();
    if (!message.trim() || loading) return;
    const text = message.trim();
    setMessage("");
    setError("");
    setMessages((m) => [...m, { role: "user", content: text }]);
    setLoading(true);
    try {
      const res = await apiFetch<{ reply: string }>("/api/chat", {
        method: "POST",
        body: JSON.stringify({ message: text, mode }),
      });
      setMessages((m) => [...m, { role: "assistant", content: res.reply }]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">AI Chat (Local Ollama)</h1>
        <select className="px-3 py-1.5 rounded-lg bg-[#101536] border border-indigo-500/20 text-sm" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option>General</option><option>Proposal</option><option>Technical</option><option>Meeting Notes</option>
        </select>
      </div>
      {error && <div className="p-3 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-sm">{error}</div>}
      <div className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-4 min-h-[320px] space-y-3">
        {messages.length === 0 ? (
          <p className="text-sm text-slate-400">Ask anything using your local Ollama model (default: llama3.2:1b).</p>
        ) : messages.map((m, i) => (
          <div key={i} className={`p-3 rounded-xl text-sm max-w-2xl ${m.role === "user" ? "ml-auto bg-violet-600 text-white" : "bg-[#0B0F29] border border-indigo-500/20"}`}>
            {m.content}
          </div>
        ))}
      </div>
      <form onSubmit={onSend} className="flex gap-2">
        <input className="flex-1 px-3 py-2 rounded-xl bg-[#101536] border border-indigo-500/20 text-sm" placeholder="Type a message..." value={message} onChange={(e) => setMessage(e.target.value)} />
        <button disabled={loading} className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-sm font-semibold">
          {loading ? "Thinking..." : "Send"}
        </button>
      </form>
    </div>
  );
}
