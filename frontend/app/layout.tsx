import "./globals.css";
import { AppShell } from "../components/AppShell";

export const metadata = {
  title: "FreelanceMate AI — Your AI Freelancing Partner",
  description: "Local-first AI freelancing workspace",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
