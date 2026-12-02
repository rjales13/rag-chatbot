import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Paperchat",
  description: "Ask questions about your PDFs.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <div className="app-shell">
          <header className="topbar">
            <Link href="/chat" className="brand"><span className="brand-icon">P</span> Paperchat</Link>
            <nav aria-label="Main navigation">
              <Link href="/chat">Chat</Link>
              <Link href="/documents">Documents</Link>
            </nav>
          </header>
          <main className="main-content">{children}</main>
        </div>
      </body>
    </html>
  );
}
