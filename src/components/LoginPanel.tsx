"use client";

import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  FileStack,
  GitMerge,
  Lock,
  ShieldCheck,
  Sparkles,
  Terminal,
  UserCheck,
} from "lucide-react";
import type { User } from "@/lib/types";

interface LoginPanelProps {
  onSuccess: (user: User) => void;
}

export function LoginPanel({ onSuccess }: LoginPanelProps) {
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [portalHint, setPortalHint] = useState<"engineer" | "admin">("engineer");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Registration fields
  const [name, setName] = useState("");
  const [team, setTeam] = useState("Telemetry Ingestion");
  const [track, setTrack] = useState("Ingestion Pipeline");
  const [weeklyHours, setWeeklyHours] = useState(6);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === "signin" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "signin"
          ? { email, password }
          : { name, email, password, team, track, weeklyHours };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Authentication failed. Please check your credentials.");
        return;
      }
      onSuccess(data.user);
    } catch {
      setError("Network error while connecting to authentication service.");
    } finally {
      setLoading(false);
    }
  }

  function fillDemoAccount(role: "engineer" | "admin") {
    setMode("signin");
    setPortalHint(role);
    setError(null);
    if (role === "admin") {
      setEmail("admin@aegiscore.dev");
      setPassword("Admin!2026");
    } else {
      setEmail("alex.rivera@aegiscore.dev");
      setPassword("Engineer!2026");
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand & Platform Capabilities Panel */}
      <aside
        aria-label="Platform overview"
        className="lg:w-[48%] bg-slate-950 text-slate-100 p-8 sm:p-12 lg:p-14 flex flex-col justify-between relative overflow-hidden"
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, #3b82f6 0%, transparent 45%), radial-gradient(circle at 80% 80%, #6366f1 0%, transparent 40%)",
          }}
        />
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2.5 rounded-full bg-slate-900/90 border border-slate-800 px-3.5 py-1.5 text-xs font-medium text-sky-300 mb-8">
            <Cpu className="h-4 w-4 text-sky-400" aria-hidden="true" />
            AegisForge Engineering Intelligence
          </div>

          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white leading-tight">
            Turn decades of unstructured system lore into{" "}
            <span className="text-sky-400">Day-1 production readiness.</span>
          </h1>
          <p className="mt-4 text-slate-300 text-base leading-relaxed max-w-xl">
            Ingests PDFs, Word specs, PowerPoint decks, OneNote dumps, videos,
            transcripts, and sample code—automatically deduplicating 25+ years of
            overlap and adapting to every engineer’s live workload.
          </p>

          <dl className="mt-10 space-y-5">
            <div className="flex items-start gap-3.5">
              <div className="mt-0.5 rounded-lg bg-slate-900 border border-slate-800 p-2 text-sky-400">
                <FileStack className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <dt className="text-sm font-semibold text-white">
                  Multi-Format Analysis & AI Topic Synthesis
                </dt>
                <dd className="text-sm text-slate-400 mt-0.5">
                  Parses legacy artifacts across 7 formats, surfaces production-critical
                  invariants first, and builds active recall checkpoints.
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="mt-0.5 rounded-lg bg-slate-900 border border-slate-800 p-2 text-indigo-400">
                <GitMerge className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <dt className="text-sm font-semibold text-white">
                  Semantic Deduplication & Version Consolidation
                </dt>
                <dd className="text-sm text-slate-400 mt-0.5">
                  Detects exact copies, superseded slide decks, and video-transcript
                  pairs so engineers never study obsolete material twice.
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <div className="mt-0.5 rounded-lg bg-slate-900 border border-slate-800 p-2 text-emerald-400">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <dt className="text-sm font-semibold text-white">
                  Workload-Aware On-the-Job Pacing
                </dt>
                <dd className="text-sm text-slate-400 mt-0.5">
                  Locks critical safety knowledge into Week 1 while flexing deep dives
                  around sprint crunches and on-call rotations.
                </dd>
              </div>
            </div>
          </dl>
        </div>

        <div className="relative z-10 mt-10 pt-6 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
            <span>Role-Based Access & Signed Session Auth</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-slate-300">
            <Terminal className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span>Corpus: AegisCore (1999–2026)</span>
          </div>
        </div>
      </aside>

      {/* Right Authentication Card */}
      <main
        id="main-content"
        className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14"
      >
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-7 sm:p-9">
          {/* Role Portal Selector */}
          <div
            role="tablist"
            aria-label="Portal role selection"
            className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1 mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={portalHint === "engineer"}
              onClick={() => setPortalHint("engineer")}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition ${
                portalHint === "engineer"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <UserCheck className="h-4 w-4 text-blue-600" aria-hidden="true" />
              Engineer Portal
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={portalHint === "admin"}
              onClick={() => {
                setPortalHint("admin");
                setMode("signin");
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium transition ${
                portalHint === "admin"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Lock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              Admin Console
            </button>
          </div>

          <div className="mb-6">
            <h2 className="text-2xl font-semibold text-slate-900 tracking-tight">
              {mode === "signin"
                ? portalHint === "admin"
                  ? "Administrator Sign In"
                  : "Engineer Sign In"
                : "Create Engineer Account"}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {mode === "signin"
                ? portalHint === "admin"
                  ? "Manage knowledge corpus, review AI topics, resolve duplicates, and track cohort readiness."
                  : "Access your personalized, workload-adaptive system onboarding plan."
                : "Set up your onboarding profile and weekly learning availability."}
            </p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "register" && (
              <div>
                <label
                  htmlFor="reg-name"
                  className="block text-sm font-medium text-slate-700 mb-1"
                >
                  Full Name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Jordan Taylor"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Work Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  portalHint === "admin"
                    ? "admin@aegiscore.dev"
                    : "alex.rivera@aegiscore.dev"
                }
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-sm font-medium text-slate-700 mb-1"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 rounded"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {mode === "register" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="reg-track"
                    className="block text-sm font-medium text-slate-700 mb-1"
                  >
                    Primary Track
                  </label>
                  <select
                    id="reg-track"
                    value={track}
                    onChange={(e) => setTrack(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 bg-white"
                  >
                    <option value="Ingestion Pipeline">Ingestion Pipeline</option>
                    <option value="Consensus & State Store">Consensus & State Store</option>
                    <option value="Telemetry Protocol">Telemetry Protocol</option>
                    <option value="Deployment & Incident Runbooks">SRE & Runbooks</option>
                    <option value="Auth & Zero-Trust">Auth & Zero-Trust</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="reg-hours"
                    className="block text-sm font-medium text-slate-700 mb-1"
                  >
                    Weekly Study Hours
                  </label>
                  <input
                    id="reg-hours"
                    type="number"
                    min={1}
                    max={25}
                    value={weeklyHours}
                    onChange={(e) => setWeeklyHours(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="reg-team"
                    className="block text-sm font-medium text-slate-700 mb-1"
                  >
                    Engineering Team
                  </label>
                  <input
                    id="reg-team"
                    type="text"
                    value={team}
                    onChange={(e) => setTeam(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 transition cursor-pointer"
            >
              {loading
                ? "Authenticating..."
                : mode === "signin"
                ? "Sign In to Workspace"
                : "Create Account & Generate Plan"}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          {portalHint === "engineer" && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode((m) => (m === "signin" ? "register" : "signin"));
                  setError(null);
                }}
                className="text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline"
              >
                {mode === "signin"
                  ? "New to the team? Create an engineer onboarding account"
                  : "Already have an account? Sign in"}
              </button>
            </div>
          )}

          {/* Quick-Fill Demo Credentials Box */}
          <div className="mt-7 pt-5 border-t border-slate-200">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2.5">
              Quick Demo Credentials
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => fillDemoAccount("engineer")}
                className="text-left rounded-xl border border-slate-200 bg-slate-50 hover:bg-blue-50 hover:border-blue-200 p-3 transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Novice Engineer
                  </span>
                  <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                </div>
                <p className="text-[11px] font-mono text-slate-600 mt-1 truncate">
                  alex.rivera@aegiscore.dev
                </p>
                <p className="text-[11px] font-mono text-slate-500">Engineer!2026</p>
              </button>

              <button
                type="button"
                onClick={() => fillDemoAccount("admin")}
                className="text-left rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 p-3 transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900">
                    Platform Admin
                  </span>
                  <Lock className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                </div>
                <p className="text-[11px] font-mono text-slate-600 mt-1 truncate">
                  admin@aegiscore.dev
                </p>
                <p className="text-[11px] font-mono text-slate-500">Admin!2026</p>
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
