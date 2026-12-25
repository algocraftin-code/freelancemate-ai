"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/meetings", label: "AI Meeting" },
  { href: "/ai-chat", label: "AI Chat" },
  { href: "/proposals", label: "Proposals" },
  { href: "/clients", label: "Clients" },
  { href: "/projects", label: "Projects" },
  { href: "/estimator", label: "Estimator" },
  { href: "/invoices", label: "Invoices" },
  { href: "/technical-assistant", label: "Technical Assistant" },
  { href: "/analytics", label: "Analytics" },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="w-60 shrink-0 bg-[#0C102B] border-r border-indigo-500/20 p-4 flex flex-col gap-1 min-h-screen">
      <div className="mb-4 px-2">
        <div className="text-base font-bold text-white">FreelanceMate AI</div>
        <div className="text-xs text-slate-400">Next.js + FastAPI + SQLite</div>
      </div>
      {NAV.map((item) => {
        const active = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={`px-3 py-2 rounded-xl text-sm transition ${
              active
                ? "bg-gradient-to-r from-[#5E3FF8] to-[#8B5CF6] text-white font-semibold shadow-lg"
                : "text-slate-300 hover:bg-indigo-500/15"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </aside>
  );
}
