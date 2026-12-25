"use client";
import { useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

export default function DashboardPage() {
  const [health, setHealth] = useState<any>(null);
  const [clients, setClients] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([
      apiFetch("/health"),
      apiFetch<any[]>("/api/clients"),
      apiFetch<any[]>("/api/projects"),
    ])
      .then(([h, c, p]) => {
        setHealth(h);
        setClients(c);
        setProjects(p);
      })
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl p-6 bg-gradient-to-r from-[#1b1750] via-[#2a1e72] to-[#4c2bd9] border border-violet-400/30">
        <h1 className="text-2xl font-bold">FreelanceMate AI — Milestone 1</h1>
        <p className="text-sm text-indigo-100/80 mt-1">
          FastAPI + SQLAlchemy + SQLite + Ollama ({health?.default_model || "llama3.2:1b"})
        </p>
      </div>

      {error && (
        <div className="rounded-xl p-4 bg-rose-950/60 border border-rose-500/40 text-rose-200 text-sm">
          Backend unreachable: {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-2xl p-4 bg-[#101536] border border-indigo-500/20">
          <div className="text-xs text-slate-400">Clients</div>
          <div className="text-2xl font-bold mt-1">{clients.length}</div>
        </div>
        <div className="rounded-2xl p-4 bg-[#101536] border border-indigo-500/20">
          <div className="text-xs text-slate-400">Projects</div>
          <div className="text-2xl font-bold mt-1">{projects.length}</div>
        </div>
        <div className="rounded-2xl p-4 bg-[#101536] border border-indigo-500/20">
          <div className="text-xs text-slate-400">Ollama Status</div>
          <div className="text-sm font-semibold mt-2">
            {health?.ollama?.connected ? "Connected" : "Offline (start ollama serve)"}
          </div>
        </div>
      </div>
    </div>
  );
}
