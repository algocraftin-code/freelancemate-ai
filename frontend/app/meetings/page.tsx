"use client";
import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

export default function MeetingsPage() {
  const [meetings, setMeetings] = useState<any[]>([]);
  const [active, setActive] = useState<any>(null);
  const [line, setLine] = useState("");
  const [reply, setReply] = useState("");
  const [discloseAi, setDiscloseAi] = useState(true);
  const [msg, setMsg] = useState("");

  async function load() {
    const list = await apiFetch<any[]>("/api/meetings");
    setMeetings(list);
    if (list.length > 0 && !active) {
      setActive(list[0]);
      setReply(list[0].suggested_reply || "");
    }
  }
  useEffect(() => { load(); }, []);

  async function createMeeting() {
    const created = await apiFetch<any>("/api/meetings", {
      method: "POST",
      body: JSON.stringify({ title: "Client Discovery Call", mode: "Hybrid", consent_confirmed: true }),
    });
    setActive(created);
    setReply(created.suggested_reply || "");
    await load();
  }

  async function sendTurn(e: FormEvent) {
    e.preventDefault();
    if (!active || !line.trim()) return;
    const updated = await apiFetch<any>(`/api/meetings/${active.id}/turn`, {
      method: "POST",
      body: JSON.stringify({ speaker: "Client", text: line.trim() }),
    });
    setActive(updated);
    setReply(updated.suggested_reply || "");
    setLine("");
  }

  async function approveAndSpeak(speak: boolean) {
    if (!active || !reply.trim()) return;
    const res = await apiFetch<any>(`/api/meetings/${active.id}/approve`, {
      method: "POST",
      body: JSON.stringify({ text: reply.trim(), speak, disclose_ai: discloseAi }),
    });
    setActive(res);
    setMsg(speak ? "Approved & speaking via macOS say!" : "Approved & saved to transcript.");
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">AI Meeting Assistant</h1>
          <p className="text-xs text-slate-400">Manual transcript mode + Hindi explanation + approval-gated macOS voice</p>
        </div>
        <button onClick={createMeeting} className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-sm font-semibold">
          + New Meeting
        </button>
      </div>
      {msg && <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-xs">{msg}</div>}
      {!active ? (
        <div className="p-8 text-center rounded-2xl bg-[#101536] border border-indigo-500/20 text-sm text-slate-400">
          No meetings yet. Click &quot;+ New Meeting&quot; to start.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20 space-y-3">
            <h2 className="font-semibold text-sm">Live Transcript ({active.title})</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {(active.transcript || []).map((t: any, i: number) => (
                <div key={i} className="p-2.5 rounded-xl bg-[#0B0F29] text-sm">
                  <span className="text-xs font-semibold text-violet-300">{t.speaker}: </span>
                  {t.text}
                </div>
              ))}
            </div>
            <form onSubmit={sendTurn} className="flex gap-2">
              <input className="flex-1 px-3 py-2 rounded-lg bg-[#0B0F29] border border-indigo-500/20 text-sm" placeholder="Paste what client said..." value={line} onChange={(e) => setLine(e.target.value)} />
              <button className="px-4 py-2 rounded-lg bg-violet-600 text-sm font-semibold">Analyze</button>
            </form>
          </div>
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-[#101536] border border-amber-500/30">
              <h2 className="font-semibold text-sm text-amber-300 mb-2">AI Explanation (Hindi)</h2>
              <p className="text-sm text-slate-200">{active.hindi_explanation || "Client ki line add karne par yahan Hindi explanation dikhega."}</p>
            </div>
            <div className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20 space-y-3">
              <h2 className="font-semibold text-sm">Suggested Reply (English — Editable)</h2>
              <textarea className="w-full p-3 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-sm min-h-[96px]" value={reply} onChange={(e) => setReply(e.target.value)} />
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input type="checkbox" checked={discloseAi} onChange={(e) => setDiscloseAi(e.target.checked)} />
                Disclose AI assistant identity (never impersonate freelancer)
              </label>
              <div className="flex gap-2">
                <button onClick={() => approveAndSpeak(true)} className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-xs font-semibold">Approve & Speak (macOS)</button>
                <button onClick={() => approveAndSpeak(false)} className="px-4 py-2 rounded-xl bg-white/10 text-xs font-semibold">Approve Text Only</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
