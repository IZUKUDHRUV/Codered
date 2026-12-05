import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "AegisForge | AI Engineering Onboarding & Knowledge Platform",
  description:
    "AI-powered training platform that organizes decades of unstructured engineering materials, deduplicates overlaps, and builds adaptive on-the-job learning plans.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
