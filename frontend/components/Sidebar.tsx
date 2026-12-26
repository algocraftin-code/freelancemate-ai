"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { clearAuthSession, getStoredUser } from "../services/api";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: "⌂" },
  { href: "/meetings", label: "AI Meeting", icon: "🎥", live: true },
  { href: "/ai-chat", label: "AI Chat", icon: "💬" },
  { href: "/proposals", label: "Proposals", icon: "📄" },
  { href: "/clients", label: "Clients", icon: "👥" },
  { href: "/projects", label: "Projects", icon: "📁" },
  { href: "/estimator", label: "Estimator", icon: "🧮" },
  { href: "/invoices", label: "Invoices", icon: "🧾" },
  { href: "/technical-assistant", label: "Technical Assistant", icon: "🛠️" },
  { href: "/analytics", label: "Analytics", icon: "📊" },
  { href: "/settings", label: "Settings", icon: "⚙️" },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<{ name: string; role?: string } | null>(null);

  useEffect(() => {
    const sync = () => setUser(getStoredUser());
    sync();
    window.addEventListener("fm-auth-change", sync);
    return () => window.removeEventListener("fm-auth-change", sync);
  }, []);

  const displayName = user?.name || "Rohit Sharma";
  const initials = displayName
    .split(/\s+/)
    .map((p) => p[0] || "")
    .join("")
    .slice(0, 2)
    .toUpperCase() || "RS";

  return (
    <aside className="w-[248px] shrink-0 bg-gradient-to-b from-[#0D1230] to-[#090C22] border-r border-indigo-500/20 px-3.5 py-4 flex flex-col min-h-screen">
      <Link href="/dashboard" className="flex items-center gap-2.5 px-1.5 pb-4">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#6B48FF] via-[#9B51E0] to-[#38BDF8] flex items-center justify-center shadow-[0_6px_18px_rgba(107,72,255,0.45)] font-extrabold text-white text-lg">
          F
        </div>
        <div>
          <div className="text-[15px] font-bold text-white leading-tight">FreelanceMate AI</div>
          <div className="text-[10.5px] text-slate-400">Your AI Freelancing Partner</div>
        </div>
      </Link>

      <nav className="flex-1 flex flex-col gap-1 overflow-y-auto">
        {NAV.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13.5px] transition ${
                active
                  ? "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white font-semibold shadow-[0_8px_24px_rgba(109,74,255,0.38)]"
                  : "text-slate-300 hover:bg-indigo-500/15 hover:text-white"
              }`}
            >
              <span className="text-sm opacity-90">{item.icon}</span>
              <span className="flex-1">{item.label}</span>
              {item.live && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-[0_0_10px_rgba(244,63,94,0.45)]">
                  Live
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="mt-3 p-3.5 rounded-2xl bg-gradient-to-br from-[#2C2262]/65 to-[#131737]/90 border border-violet-400/25">
        <div className="flex items-center gap-2 text-xs font-bold text-white mb-1">
          <span className="text-amber-400">👑</span> Upgrade to Pro
        </div>
        <p className="text-[11px] text-slate-300 leading-snug mb-2.5">
          Unlock more power for your freelancing journey.
        </p>
        <Link
          href="/settings"
          className="block w-full text-center py-1.5 rounded-xl bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white text-xs font-semibold shadow-[0_6px_20px_rgba(109,74,255,0.35)] hover:brightness-110"
        >
          Go Pro →
        </Link>
      </div>

      <div className="mt-3 pt-2.5 px-1.5 border-t border-white/10 flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-violet-500 flex items-center justify-center text-xs font-bold text-white shrink-0">
          {initials}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-white truncate">{displayName}</div>
          <div className="text-[11px] text-slate-400">{user ? "Signed In" : "Local Guest"}</div>
        </div>
        {user ? (
          <button
            type="button"
            onClick={() => { clearAuthSession(); router.push("/login"); }}
            className="text-[11px] text-rose-300 hover:underline"
          >
            Logout
          </button>
        ) : (
          <Link href="/login" className="text-[11px] text-violet-300 hover:underline">
            Login
          </Link>
        )}
      </div>
    </aside>
  );
}
