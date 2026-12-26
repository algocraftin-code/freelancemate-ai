"use client";
import { FormEvent, useState } from "react";
import { apiFetch } from "../../services/api";

const MODES = [
  { id: "Explain", label: "Code Explain" },
  { id: "Debug", label: "Debug" },
  { id: "Documentation", label: "Docs" },
  { id: "Refactor", label: "Refactor" },
];

export default function TechnicalAssistantPage() {
  const [mode, setMode] = useState("Explain");
  const [language, setLanguage] = useState("python");
  const [code, setCode] = useState(`def hello():\n    print("Hello")\n    return True`);
  const [output, setOutput] = useState("");
  const [loading, setLoading] = useState(false);

  async function onAnalyze(e: FormEvent) {
    e.preventDefault();
    if (!code.trim() || loading) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ output_text: string }>("/api/technical", {
        method: "POST",
        body: JSON.stringify({ title: `${mode} (${language})`, mode, language, input_code: code }),
      });
      setOutput(res.output_text);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#5E3FF8] to-[#8B5CF6] flex items-center justify-center text-white text-lg">🛠️</div>
          <div>
            <h1 className="text-xl font-bold text-white">Technical Assistant</h1>
            <p className="text-xs text-slate-400">Code editor, explanation &amp; suggested improvements (read-only)</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex bg-[#101536] border border-indigo-500/20 rounded-xl p-1 gap-1">
            {MODES.map((m) => (
              <button key={m.id} onClick={() => setMode(m.id)} className={`px-3 py-1 rounded-lg text-xs font-semibold ${mode === m.id ? "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white" : "text-slate-300"}`}>
                {m.label}
              </button>
            ))}
          </div>
          <select value={language} onChange={(e) => setLanguage(e.target.value)} className="px-3 py-1.5 rounded-xl bg-[#101536] border border-indigo-500/20 text-xs text-slate-200">
            <option>python</option><option>typescript</option><option>sql</option><option>bash</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={onAnalyze} className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-4 space-y-3">
          <textarea
            className="w-full min-h-[320px] p-4 rounded-xl bg-[#070A1C] border border-indigo-500/25 font-mono text-xs text-sky-200 outline-none"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
          <button disabled={loading} className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white text-xs font-semibold shadow-[0_6px_18px_rgba(109,74,255,0.35)]">
            {loading ? "Analyzing..." : `Analyze (${mode})`}
          </button>
        </form>

        <section className="rounded-2xl bg-[#101536] border border-indigo-500/20 p-4 space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-semibold text-white">Explanation</h2>
            {output && <button onClick={() => navigator.clipboard?.writeText(output)} className="px-2.5 py-1 rounded-lg bg-white/10 text-xs">Copy</button>}
          </div>
          <div className="p-4 rounded-xl bg-[#0B0F29] border border-indigo-500/20 min-h-[320px] text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
            {output || "Click Analyze to view structured explanation, debugging checks, or documentation."}
          </div>
        </section>
      </div>
    </div>
  );
}
