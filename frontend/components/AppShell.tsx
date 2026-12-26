"use client";
import { usePathname } from "next/navigation";
import React from "react";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthPage = pathname === "/login" || pathname === "/register";

  if (isAuthPage) {
    return <main className="min-h-screen w-full bg-[#06091B] flex items-center justify-center p-4">{children}</main>;
  }

  return (
    <div className="flex min-h-screen bg-[#06091B] text-slate-100 antialiased">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Topbar />
        <main className="flex-1 p-5 lg:p-6 max-w-[1520px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
