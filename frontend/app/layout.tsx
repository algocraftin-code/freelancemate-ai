import "./globals.css";
import { Sidebar } from "../components/Sidebar";

export const metadata = {
  title: "FreelanceMate AI — Next.js + FastAPI",
  description: "Local-first AI freelancing workspace",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen bg-[#06091B] text-slate-100">
        <Sidebar />
        <main className="flex-1 p-6 max-w-6xl">{children}</main>
      </body>
    </html>
  );
}
