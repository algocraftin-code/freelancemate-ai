"use client";
import Link from "next/link";
import { FormEvent, useEffect, useRef, useState } from "react";
import { apiFetch, getStoredToken } from "../../services/api";

function fmtTimer(sec: number) {
  const hh = String(Math.floor(sec / 3600)).padStart(2, "0");
  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export default function MeetingsPage() {
  const [meetings, setMeetings] = useState<any[]>([]);
  const [active, setActive] = useState<any>(null);
  const [voices, setVoices] = useState<{ name: string; label: string }[]>([
    { name: "Rishi", label: "Rishi (Indian English)" },
    { name: "Samantha", label: "Samantha (US English)" },
    { name: "Daniel", label: "Daniel (UK English)" },
    { name: "Lekha", label: "Lekha (Hindi)" },
  ]);
  const [voice, setVoice] = useState("Rishi");
  const [line, setLine] = useState("");
  const [reply, setReply] = useState("");
  const [mode, setMode] = useState("Hybrid");
  const [langView, setLangView] = useState<"EN" | "HI">("EN");
  const [isLive, setIsLive] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [discloseAi, setDiscloseAi] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  async function load() {
    const [list, vRes] = await Promise.all([
      apiFetch<any[]>("/api/meetings"),
      apiFetch<{ voices: any[] }>("/api/speech/voices").catch(() => ({ voices: [] })),
    ]);
    setMeetings(list);
    if (vRes.voices?.length) setVoices(vRes.voices);
    if (list.length > 0 && !active) {
      setActive(list[0]);
      setReply(list[0].suggested_reply || "");
    }
  }
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!isLive) return;
    const t = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [isLive]);

  async function createMeeting() {
    const created = await apiFetch<any>("/api/meetings", {
      method: "POST",
      body: JSON.stringify({ title: `Client Call #${meetings.length + 1}`, mode, consent_confirmed: true }),
    });
    setActive(created);
    setReply(created.suggested_reply || "");
    setIsLive(true);
    setElapsed(0);
    await load();
  }

  async function sendTurn(e: FormEvent) {
    e.preventDefault();
    if (!active || !line.trim()) return;
    setError("");
    const updated = await apiFetch<any>(`/api/meetings/${active.id}/turn`, {
      method: "POST",
      body: JSON.stringify({ speaker: "Client", text: line.trim() }),
    });
    setActive(updated);
    setReply(updated.suggested_reply || "");
    setLine("");
  }

  async function toggleMicRecording() {
    if (!active) return;
    setError("");
    if (recording && mediaRecRef.current) {
      mediaRecRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        const form = new FormData();
        form.append("file", blob, "mic.webm");
        form.append("speaker", "Client");
        setTranscribing(true);
        setMsg("Transcribing audio locally with faster-whisper...");
        try {
          const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
          const token = getStoredToken();
          const res = await fetch(`${apiBase}/api/meetings/${active.id}/transcribe-audio`, {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body: form,
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.detail || "Transcription failed");
          if (data.meeting) {
            setActive(data.meeting);
            setReply(data.meeting.suggested_reply || "");
          }
          setMsg(data.transcribed_text ? `Transcribed: "${data.transcribed_text}"` : "No speech detected in clip.");
        } catch (err: any) {
          setError(err.message);
        } finally {
          setTranscribing(false);
        }
      };
      mediaRecRef.current = rec;
      rec.start();
      setRecording(true);
      setMsg("Recording microphone... click mic again to stop & transcribe.");
    } catch (err: any) {
      setError(`Microphone access denied or unavailable: ${err.message}`);
    }
  }

  async function approveAndSpeak(speak: boolean) {
    if (!active || !reply.trim()) return;
    setError("");
    const res = await apiFetch<any>(`/api/meetings/${active.id}/approve`, {
      method: "POST",
      body: JSON.stringify({ text: reply.trim(), speak, disclose_ai: discloseAi, voice }),
    });
    setActive(res);
    setMsg(speak ? `Approved & speaking with ${voice} voice!` : "Approved & saved to transcript.");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#5E3FF8] to-[#8B5CF6] flex items-center justify-center text-white text-xl shadow-[0_8px_24px_rgba(109,74,255,0.4)]">
            🎥
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">AI Meeting Assistant</h1>
            <p className="text-xs text-slate-400">Live Mic (faster-whisper) + Hindi Explanation + Natural Mac Voice ({voice})</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <select value={voice} onChange={(e) => setVoice(e.target.value)} aria-label="Voice" className="px-3 py-2 rounded-xl bg-[#101536] border border-indigo-500/25 text-xs text-slate-200">
            {voices.map((v) => <option key={v.name} value={v.name}>{v.label}</option>)}
          </select>
          <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Meeting mode" className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-xs font-semibold text-white outline-none">
            <option>Hybrid</option><option>Manual Transcript</option><option>Discovery Call</option>
          </select>
          <button onClick={createMeeting} className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-violet-600/30 border border-indigo-500/20 text-xs font-semibold">
            + New Meeting
          </button>
        </div>
      </div>

      {error && <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs">{error}</div>}
      {msg && <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-200 text-xs">{msg}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_265px] gap-4 items-start">
        <div className="space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[#101536] border border-indigo-500/20">
            <div className="flex items-center gap-3">
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${isLive ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30" : "bg-violet-500/20 text-violet-200 border border-violet-500/30"}`}>
                <span className={`w-2 h-2 rounded-full ${isLive ? "bg-emerald-400" : "bg-rose-400"}`} />
                {isLive ? "Live" : "Ready"}
              </span>
              <span className="font-mono text-sm font-bold text-white">{fmtTimer(elapsed)}</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[11px] font-semibold">Whisper Mic Ready</span>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setIsLive(!isLive)} className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${isLive ? "bg-rose-500/20 border border-rose-500/40 text-rose-200" : "bg-violet-600 text-white"}`}>
                {isLive ? "End Meeting" : "Start Session"}
              </button>
            </div>
          </div>

          {!active ? (
            <div className="p-10 text-center rounded-2xl bg-[#101536] border border-indigo-500/20 space-y-3">
              <p className="text-sm text-slate-300">No active meeting selected yet.</p>
              <button onClick={createMeeting} className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-sm font-semibold text-white">
                Start New Meeting Workspace
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="font-semibold text-sm text-white">🎙️ Live Transcript</h2>
                      <div className="inline-flex bg-[#0A0E26] border border-indigo-500/20 rounded-lg p-0.5 text-[11px]">
                        <button onClick={() => setLangView("EN")} className={`px-2 py-0.5 rounded ${langView === "EN" ? "bg-violet-600 text-white" : "text-slate-400"}`}>EN</button>
                        <button onClick={() => setLangView("HI")} className={`px-2 py-0.5 rounded ${langView === "HI" ? "bg-violet-600 text-white" : "text-slate-400"}`}>⇄ HI</button>
                      </div>
                    </div>
                    <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                      {(active.transcript || []).length === 0 ? (
                        <p className="text-xs text-slate-400 py-6 text-center">Click the mic button below to record &amp; transcribe, or type a client line.</p>
                      ) : (active.transcript || []).map((t: any, i: number) => (
                        <div key={i} className="flex gap-2.5 p-2.5 rounded-xl bg-white/[0.03]">
                          <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${t.speaker === "Client" ? "bg-sky-500/25 text-sky-300" : "bg-violet-500/30 text-violet-200"}`}>
                            {t.speaker === "Client" ? "C" : "R"}
                          </div>
                          <div className="text-sm text-slate-100">
                            <div className="text-xs text-slate-400 font-semibold">{t.speaker}</div>
                            {t.text}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <form onSubmit={sendTurn} className="flex gap-2 mt-3 pt-3 border-t border-white/10">
                    <input className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-sm outline-none" placeholder="Or type/paste client line..." value={line} onChange={(e) => setLine(e.target.value)} />
                    <button className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-xs font-semibold text-white shrink-0">Analyze</button>
                  </form>
                </div>

                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-[#101536] border border-amber-500/30">
                    <div className="flex items-center justify-between mb-2">
                      <h2 className="font-semibold text-sm text-amber-300">✨ AI Explanation (Hindi)</h2>
                      <button onClick={() => { navigator.clipboard?.writeText(active.hindi_explanation || ""); setMsg("Hindi explanation copied!"); }} className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-xs">Copy</button>
                    </div>
                    <div className="p-3 rounded-xl bg-[#0B0F29] border border-amber-500/20 text-sm text-slate-100 min-h-[84px]">
                      {active.hindi_explanation || "क्लाइंट की बात जोड़ने पर यहाँ हिंदी में आसान मतलब दिखेगा।"}
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="font-semibold text-sm text-white">✈️ Suggested Reply (English)</h2>
                      <span className="px-2 py-0.5 rounded-full bg-violet-500/20 text-[11px] text-violet-200">Editable</span>
                    </div>
                    <textarea className="w-full p-3 rounded-xl bg-[#0B0F29] border border-indigo-500/20 text-sm min-h-[100px] outline-none" value={reply} onChange={(e) => setReply(e.target.value)} />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20">
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="font-semibold text-sm text-white">📝 Meeting Notes</h2>
                    <button onClick={() => window.print()} className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-xs">Download PDF</button>
                  </div>
                  <ul className="space-y-1.5 text-xs text-slate-300">
                    {(active.notes || []).length === 0
                      ? <li className="text-slate-500">Notes will appear as client lines are analyzed.</li>
                      : (active.notes || []).map((n: any, idx: number) => <li key={idx}>✅ {n.content}</li>)}
                  </ul>
                </div>

                {/* Real Mic Capture with faster-whisper */}
                <div className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20 flex flex-col items-center justify-between text-center">
                  <h2 className="font-semibold text-sm text-white self-start">🎙️ Live Mic (Whisper)</h2>
                  <div className="flex items-center gap-3 py-4">
                    <div className="flex items-center gap-1 h-8">{[10, 22, 14, 28, 16].map((h, i) => <span key={i} className={`w-1 rounded-full ${recording ? "bg-rose-400 animate-pulse" : "bg-gradient-to-b from-sky-400 to-violet-500"}`} style={{ height: h }} />)}</div>
                    <button
                      onClick={toggleMicRecording}
                      disabled={transcribing}
                      className={`w-12 h-12 rounded-full text-white text-lg transition ${
                        recording
                          ? "bg-rose-600 shadow-[0_0_24px_rgba(244,63,94,0.8)]"
                          : "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] shadow-[0_0_24px_rgba(124,77,255,0.65)]"
                      }`}
                      title="Record microphone & transcribe with faster-whisper"
                    >
                      {transcribing ? "⏳" : recording ? "⏹️" : "🎙️"}
                    </button>
                    <div className="flex items-center gap-1 h-8">{[16, 28, 14, 22, 10].map((h, i) => <span key={i} className={`w-1 rounded-full ${recording ? "bg-rose-400 animate-pulse" : "bg-gradient-to-b from-sky-400 to-violet-500"}`} style={{ height: h }} />)}</div>
                  </div>
                  <span className="text-xs text-slate-400">
                    {transcribing ? "Transcribing..." : recording ? "Recording... tap to stop" : "Tap mic to record & transcribe"}
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20 flex flex-col justify-between gap-3">
                  <div>
                    <div className="font-semibold text-sm text-emerald-400">✅ Ready to Send</div>
                    <p className="text-xs text-slate-400 mt-1">Voice: <strong>{voice}</strong> (requires your approval)</p>
                    <label className="flex items-center gap-2 text-[11px] text-slate-300 mt-2.5">
                      <input type="checkbox" checked={discloseAi} onChange={(e) => setDiscloseAi(e.target.checked)} />
                      Prefix reply with AI assistant disclosure
                    </label>
                  </div>
                  <div className="space-y-2">
                    <button onClick={() => approveAndSpeak(true)} className="w-full py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-xs font-semibold text-white">🔊 Approve &amp; Speak ({voice})</button>
                    <button onClick={() => approveAndSpeak(false)} className="w-full py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-slate-200">✏️ Save Approved Text</button>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <aside className="rounded-2xl p-4 bg-gradient-to-b from-[#151B46] to-[#0E1333] border border-indigo-400/25 space-y-3 text-center">
          <img src="/ai-robot.jpg" alt="AI Meeting Assistant" className="w-28 h-28 mx-auto rounded-2xl object-cover border border-blue-400/35 shadow-[0_0_24px_rgba(99,68,255,0.35)]" />
          <div className="p-3 rounded-xl bg-white/5 border border-indigo-500/20 text-xs text-slate-200">
            I&apos;m your AI Meeting Assistant.<br />Always here to help! 🚀
          </div>
          <div className="text-left text-xs font-semibold text-white pt-1">Quick Actions</div>
          <div className="space-y-2 text-left">
            <Link href="/proposals" className="block px-3 py-2 rounded-xl bg-white/5 hover:bg-violet-600/25 border border-indigo-500/20 text-xs">🚀 Generate Proposal</Link>
            <Link href="/estimator" className="block px-3 py-2 rounded-xl bg-white/5 hover:bg-violet-600/25 border border-indigo-500/20 text-xs">🧮 Estimate Hours</Link>
            <Link href="/ai-chat" className="block px-3 py-2 rounded-xl bg-white/5 hover:bg-violet-600/25 border border-indigo-500/20 text-xs">💬 Open AI Chat</Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
