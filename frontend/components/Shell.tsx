"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import React, { useEffect, useState } from "react";
import { apiFetch } from "../services/api";
import { Icon } from "./ui";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: "home" as const },
  { href: "/meetings", label: "AI Meeting", icon: "video" as const },
  { href: "/ai-chat", label: "AI Chat", icon: "chat" as const },
  { href: "/proposals", label: "Proposals", icon: "file" as const },
  { href: "/clients", label: "Clients", icon: "users" as const },
  { href: "/projects", label: "Projects", icon: "folder" as const },
  { href: "/estimator", label: "Estimator", icon: "calc" as const },
  { href: "/invoices", label: "Invoices", icon: "receipt" as const },
  { href: "/technical-assistant", label: "Technical", icon: "code" as const },
  { href: "/analytics", label: "Analytics", icon: "chart" as const },
  { href: "/settings", label: "Settings", icon: "settings" as const },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [backendOk, setBackendOk] = useState<boolean | null>(null);
  const [ollamaOk, setOllamaOk] = useState(false);

  useEffect(() => {
    apiFetch<any>("/health")
      .then((h) => {
        setBackendOk(true);
        setOllamaOk(!!h?.ollama?.connected);
      })
      .catch(() => setBackendOk(false));
  }, []);

  const filteredNav = search.trim()
    ? NAV_ITEMS.filter((i) => i.label.toLowerCase().includes(search.toLowerCase()))
    : NAV_ITEMS;

  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && filteredNav.length > 0) {
      router.push(filteredNav[0].href);
      setSearch("");
    }
  }

  return (
    <div className="flex min-h-screen bg-[#0B0E1A] text-slate-100">
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Collapsible Sidebar */}
      <aside
        aria-label="Primary Navigation"
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen bg-[#0E1222] border-r border-slate-800/90 flex flex-col transition-all duration-150 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        } ${collapsed ? "w-16" : "w-56"}`}
      >
        <div className="h-14 px-3 flex items-center justify-between border-b border-slate-800/80">
          <Link href="/dashboard" className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-violet-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
              F
            </div>
            {!collapsed && <span className="font-semibold text-sm text-white truncate">FreelanceMate</span>}
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <Icon name={collapsed ? "chevronRight" : "chevronLeft"} className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-2 space-y-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? item.label : undefined}
                className={`flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] transition ${
                  active
                    ? "bg-violet-600/20 text-violet-200 border border-violet-500/35 font-medium"
                    : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 border border-transparent"
                }`}
              >
                <Icon name={item.icon} className={`w-4 h-4 shrink-0 ${active ? "text-violet-400" : ""}`} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="p-2.5 border-t border-slate-800/80">
          <Link href="/settings" className="flex items-center gap-2.5 p-1.5 rounded-lg hover:bg-slate-800/60">
            <div className="w-7 h-7 rounded-full bg-slate-700 text-slate-100 flex items-center justify-center text-xs font-semibold shrink-0">
              RS
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-200 truncate">Rohit Sharma</div>
                <div className="text-[11px] text-slate-500 truncate">Local Workspace</div>
              </div>
            )}
          </Link>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 px-4 lg:px-6 bg-[#0B0E1A]/90 backdrop-blur border-b border-slate-800/90 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-1 max-w-sm">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-slate-800/80 text-slate-300"
              aria-label="Open menu"
            >
              <Icon name="menu" className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 flex-1 bg-[#121629] border border-slate-800 rounded-lg px-2.5 py-1.5">
              <Icon name="search" className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={onSearchKey}
                placeholder="Jump to module..."
                aria-label="Jump to module"
                className="bg-transparent outline-none text-xs text-slate-200 placeholder:text-slate-500 w-full"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border ${
                backendOk === false
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-300"
                  : "bg-slate-800/80 border-slate-700 text-slate-300"
              }`}
              title={ollamaOk ? "Backend & Ollama connected" : "Backend online • Ollama offline"}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${backendOk === false ? "bg-rose-400" : ollamaOk ? "bg-emerald-400" : "bg-amber-400"}`} />
              <span>{backendOk === false ? "API Offline" : ollamaOk ? "API + Ollama" : "API Online"}</span>
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
