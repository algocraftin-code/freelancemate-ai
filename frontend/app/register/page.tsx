"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import { apiFetch, setAuthSession } from "../../services/api";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 4) {
      return setError("Password must be at least 4 characters.");
    }
    if (password !== confirmPassword) {
      return setError("Passwords do not match.");
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ access_token: string; user: any }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
      });
      setAuthSession(res.access_token, res.user);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md rounded-2xl bg-gradient-to-b from-[#151B46] to-[#0E1333] border border-indigo-500/30 p-7 shadow-2xl space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#6B48FF] via-[#9B51E0] to-[#38BDF8] flex items-center justify-center shadow-[0_6px_18px_rgba(107,72,255,0.45)] font-extrabold text-white text-xl">
          F
        </div>
        <div>
          <h1 className="text-xl font-bold text-white">Create your account</h1>
          <p className="text-xs text-slate-400">Start your local FreelanceMate AI workspace</p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs">
          {error}
        </div>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-300">Full Name</label>
          <input
            type="text"
            required
            placeholder="Rohit Sharma"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F29] border border-indigo-500/25 text-sm text-white placeholder:text-slate-500 outline-none focus:border-violet-500"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-300">Email</label>
          <input
            type="email"
            required
            placeholder="rohit@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F29] border border-indigo-500/25 text-sm text-white placeholder:text-slate-500 outline-none focus:border-violet-500"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-300">Password</label>
          <input
            type="password"
            required
            placeholder="Minimum 4 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F29] border border-indigo-500/25 text-sm text-white placeholder:text-slate-500 outline-none focus:border-violet-500"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-slate-300">Confirm Password</label>
          <input
            type="password"
            required
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-[#0B0F29] border border-indigo-500/25 text-sm text-white placeholder:text-slate-500 outline-none focus:border-violet-500"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white text-sm font-semibold shadow-[0_8px_24px_rgba(109,74,255,0.4)] hover:brightness-110 disabled:opacity-50"
        >
          {loading ? "Creating account..." : "Create Account"}
        </button>
      </form>

      <p className="text-center text-xs text-slate-400 pt-2 border-t border-white/10">
        Already have an account?{" "}
        <Link href="/login" className="text-violet-300 font-semibold hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
