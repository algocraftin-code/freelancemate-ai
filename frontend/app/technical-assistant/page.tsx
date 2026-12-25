"use client";
import { FormEvent, useState } from "react";
import { apiFetch } from "../../services/api";

export default function TechnicalAssistantPage() {
  const [mode, setMode] = useState("Explain");
  const [language, setLanguage] = useState("python");
  const [code, setCode] = useState("");
  const [output, setOutput] = useState("");

  async function onAnalyze(e: FormEvent) {
    e.preventDefault();
    const res = await apiFetch<{ output_text: string }>("/api/technical", {
      method: "POST",
      body: JSON.stringify({ mode, language, input_code: code }),
    });
    setOutput(res.output_text);
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-xl font-bold">Technical Assistant</h1>
        <div className="flex gap-2">
          <select className="px-3 py-1.5 rounded-lg bg-[#101536] border border-indigo-500/20 text-sm" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option>Explain</option><option>Debug</option><option>Documentation</option><option>Refactor</option>
          </select>
          <select className="px-3 py-1.5 rounded-lg bg-[#101536] border border-indigo-500/20 text-sm" value={language} onChange={(e) => setLanguage(e.target.value)}>
            <option>python</option><option>typescript</option><option>sql</option>
          </select>
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={onAnalyze} className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20 space-y-3">
          <textarea className="w-full min-h-[260px] p-3 rounded-xl bg-[#070A1C] border border-indigo-500/20 font-mono text-xs" placeholder="Paste code or error..." value={code} onChange={(e) => setCode(e.target.value)} required />
          <button className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-sm font-semibold">Analyze ({mode})</button>
        </form>
        <div className="p-4 rounded-2xl bg-[#101536] border border-indigo-500/20 whitespace-pre-wrap text-sm text-slate-200">
          {output || "Read-only analysis will appear here. AI never auto-modifies your local files."}
        </div>
      </div>
    </div>
  );
}
