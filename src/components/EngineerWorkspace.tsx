"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Cpu,
  ExternalLink,
  FileSearch,
  Flame,
  Gauge,
  GitBranch,
  GraduationCap,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  Sparkles,
  Terminal,
} from "lucide-react";
import type {
  AdaptivePlanSummary,
  LearnerProgressRecord,
  PlannedSession,
  TopicWithMaterials,
  User,
  WorkloadLevel,
} from "@/lib/types";
import { CriticalityBadge, MaterialTypeBadge, ProgressBadge } from "./Badges";

interface EngineerWorkspaceProps {
  initialUser: User;
  onLogout: () => void;
  onSwitchToAdmin?: () => void;
}

export function EngineerWorkspace({
  initialUser,
  onLogout,
  onSwitchToAdmin,
}: EngineerWorkspaceProps) {
  const [user, setUser] = useState<User>(initialUser);
  const [plan, setPlan] = useState<AdaptivePlanSummary | null>(null);
  const [topics, setTopics] = useState<TopicWithMaterials[]>([]);
  const [progress, setProgress] = useState<LearnerProgressRecord[]>([]);
  const [materialsSummary, setMaterialsSummary] = useState({
    totalRaw: 0,
    canonicalCount: 0,
    archivedDuplicates: 0,
  });

  const [activeTab, setActiveTab] = useState<
    "roadmap" | "study" | "concepts" | "explore"
  >("roadmap");
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [expandedMaterialId, setExpandedMaterialId] = useState<string | null>(null);

  // Quiz & notes state
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizResult, setQuizResult] = useState<{
    score: number;
    correctCount: number;
    total: number;
    passed: boolean;
  } | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [savingAction, setSavingAction] = useState(false);

  // Explorer filters
  const [searchQuery, setSearchQuery] = useState("");
  const [subsystemFilter, setSubsystemFilter] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/learn/plan");
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setPlan(data.plan);
        setTopics(data.topics);
        setProgress(data.progress);
        setMaterialsSummary(data.materialsSummary);
        if (!selectedTopicId && data.plan?.sessions?.length > 0) {
          setSelectedTopicId(data.plan.sessions[0].topicId);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [selectedTopicId]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const progressMap = useMemo(() => {
    const map = new Map<string, LearnerProgressRecord>();
    for (const p of progress) map.set(p.topicId, p);
    return map;
  }, [progress]);

  const selectedTopic = useMemo(
    () => topics.find((t) => t.id === selectedTopicId) ?? topics[0] ?? null,
    [topics, selectedTopicId]
  );

  useEffect(() => {
    if (selectedTopic) {
      const prog = progressMap.get(selectedTopic.id);
      setNotesDraft(prog?.notes ?? "");
      setQuizAnswers({});
      setQuizResult(null);
      setExpandedMaterialId(selectedTopic.materials[0]?.id ?? null);
    }
  }, [selectedTopic, progressMap]);

  async function updateSchedulePrefs(patch: Partial<User>) {
    setSavingAction(true);
    try {
      const res = await fetch("/api/learn/plan", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user);
        setPlan(data.plan);
        setBannerMsg(
          `Schedule adapted: ${data.plan.effectiveWeeklyMinutes} min/wk effective capacity across ${data.plan.estimatedTotalWeeks} week(s).`
        );
        setTimeout(() => setBannerMsg(null), 4000);
      }
    } finally {
      setSavingAction(false);
    }
  }

  async function openTopicToStudy(topicId: string) {
    setSelectedTopicId(topicId);
    setActiveTab("study");
    const current = progressMap.get(topicId);
    if (!current || current.status === "not_started") {
      await fetch("/api/learn/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topicId, action: "start" }),
      });
      loadWorkspace();
    }
  }

  async function handleSubmitQuiz(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTopic) return;
    setSavingAction(true);
    try {
      const answers = selectedTopic.quizQuestions.map((_, i) => quizAnswers[i] ?? -1);
      const res = await fetch("/api/learn/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topicId: selectedTopic.id,
          action: "submit_quiz",
          answers,
          notes: notesDraft,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setProgress(data.progress);
        setPlan(data.plan);
        setQuizResult(data.quizFeedback);
      }
    } finally {
      setSavingAction(false);
    }
  }

  async function handleQuickProgressAction(
    action: "complete" | "reinforce" | "note",
    topicId: string
  ) {
    setSavingAction(true);
    try {
      const res = await fetch("/api/learn/progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topicId,
          action,
          notes: notesDraft,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setProgress(data.progress);
        setPlan(data.plan);
        setBannerMsg(
          action === "note"
            ? "Engineering notes saved."
            : action === "reinforce"
            ? "Reinforcement check logged—next spaced review scheduled."
            : "Module marked complete and readiness updated."
        );
        setTimeout(() => setBannerMsg(null), 3500);
      }
    } finally {
      setSavingAction(false);
    }
  }

  const subsystems = useMemo(
    () => ["ALL", ...Array.from(new Set(topics.map((t) => t.subsystem)))],
    [topics]
  );

  const filteredTopics = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return topics.filter((t) => {
      if (subsystemFilter !== "ALL" && t.subsystem !== subsystemFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.subsystem.toLowerCase().includes(q) ||
        t.materials.some(
          (m) =>
            m.title.toLowerCase().includes(q) ||
            m.filename.toLowerCase().includes(q) ||
            m.summary.toLowerCase().includes(q)
        )
      );
    });
  }, [topics, subsystemFilter, searchQuery]);

  if (loading && !plan) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <Cpu className="h-8 w-8 text-blue-600 animate-pulse mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-600">
            Synthesizing your adaptive onboarding plan...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-slate-900 text-sky-400 flex items-center justify-center">
              <Cpu className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-900 tracking-tight">
                  AegisForge
                </span>
                <span className="hidden sm:inline-flex rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                  Engineer Learning Hub
                </span>
              </div>
              <p className="text-xs text-slate-500 hidden md:block">
                {user.name} · {user.team} · Track: {user.track}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {onSwitchToAdmin && (
              <button
                type="button"
                onClick={onSwitchToAdmin}
                className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 transition cursor-pointer"
              >
                <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                Admin Console
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        {bannerMsg && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>{bannerMsg}</span>
          </div>
        )}

        {/* 7-Stage AI Pipeline Strip */}
        <section
          aria-label="AI training workflow stages"
          className="rounded-xl bg-slate-900 text-slate-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-[11px]"
        >
          <span className="font-semibold text-sky-400 uppercase tracking-wider">
            AI Onboarding Workflow
          </span>
          <div className="flex flex-wrap items-center gap-1.5 font-medium">
            {[
              "1. Analyze Formats",
              "2. Structure & Deduplicate",
              "3. Concepts & Prereqs",
              "4. Duration Estimate",
              "5. Time Constraints",
              "6. Prioritize & Defer",
              "7. Assess & Space Repeat",
            ].map((step, i) => (
              <span key={step} className="inline-flex items-center gap-1.5">
                <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-100">
                  {step}
                </span>
                {i < 6 && <span className="text-slate-500">→</span>}
              </span>
            ))}
          </div>
        </section>

        {/* Hero KPI Metrics */}
        {plan && (
          <section aria-label="Onboarding readiness metrics" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Production Readiness</span>
                <Gauge className="h-4 w-4 text-blue-600" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">
                  {plan.readinessScore}%
                </span>
                <span className="text-xs text-slate-500">weighted mastery</span>
              </div>
              <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${plan.readinessScore}%` }}
                />
              </div>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Full Path Duration Estimate</span>
                <Clock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">
                  {(plan.fullPathEstimatedMinutes / 60).toFixed(1)} hrs
                </span>
                <span className="text-xs text-slate-500">
                  ({plan.fullPathEstimatedMinutes}m total)
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-600">
                Deduplicated from {(plan.fullCorpusRawMinutes / 60).toFixed(1)} hrs raw ·{" "}
                {plan.deduplicatedHoursSaved}h saved
              </p>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Prioritize & Defer Split</span>
                <ShieldAlert className="h-4 w-4 text-rose-600" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">
                  {plan.productionCriticalCompleted} / {plan.productionCriticalTotal}
                </span>
                <span className="text-xs text-slate-500">critical mastered</span>
              </div>
              <p className="mt-2 text-xs text-slate-600">
                {plan.deferredTopicsCount} module(s) deferred to on-the-job · PR by Wk{" "}
                {plan.estimatedWeeksToFirstPr}
              </p>
            </div>

            <div className="rounded-xl bg-white border border-slate-200 p-4 shadow-2xs">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Assess & Spaced Recall</span>
                <RefreshCw className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-2xl font-bold text-slate-900">
                  {plan.reinforcementDueCount}
                </span>
                <span className="text-xs text-slate-500">
                  {plan.reinforcementDueCount === 1 ? "recall due now" : "recalls due now"}
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-600">
                {plan.effectiveWeeklyMinutes}m/wk ramp · {plan.effectiveOngoingMinutes}m/wk
                on-the-job
              </p>
            </div>
          </section>
        )}

        {/* Adaptive Two-Phase Time Constraints & Workload Controls */}
        <section
          aria-label="Adaptive workload and two-phase time budget controls"
          className="rounded-xl bg-white border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
            <div>
              <h1 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-blue-600" aria-hidden="true" />
                Configurable Time Constraints & Workload Adaptation
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">
                Configure your initial onboarding window (e.g., 3 weeks) and ongoing
                on-the-job budget (e.g., 3 hrs/wk). Foundational & production-critical
                topics stay prioritized while remaining modules defer cleanly.
              </p>
            </div>
            <span className="text-[11px] font-mono text-slate-500 shrink-0">
              {materialsSummary.canonicalCount} canonical / {materialsSummary.totalRaw} raw docs
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label
                htmlFor="ramp-weeks"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                Initial Window: {user.initialRampWeeks} wk(s)
              </label>
              <input
                id="ramp-weeks"
                type="range"
                min={1}
                max={8}
                step={1}
                value={user.initialRampWeeks}
                disabled={savingAction}
                onChange={(e) =>
                  updateSchedulePrefs({ initialRampWeeks: Number(e.target.value) })
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>

            <div>
              <label
                htmlFor="initial-hours"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                Initial Ramp: {user.initialWeeklyHours}h/wk
              </label>
              <input
                id="initial-hours"
                type="range"
                min={2}
                max={20}
                step={1}
                value={user.initialWeeklyHours}
                disabled={savingAction}
                onChange={(e) =>
                  updateSchedulePrefs({ initialWeeklyHours: Number(e.target.value) })
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>

            <div>
              <label
                htmlFor="ongoing-hours"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                On-the-Job: {user.ongoingWeeklyHours}h/wk
              </label>
              <input
                id="ongoing-hours"
                type="range"
                min={1}
                max={15}
                step={1}
                value={user.ongoingWeeklyHours}
                disabled={savingAction}
                onChange={(e) =>
                  updateSchedulePrefs({ ongoingWeeklyHours: Number(e.target.value) })
                }
                className="w-full accent-indigo-600 cursor-pointer"
              />
            </div>

            <div>
              <label
                htmlFor="workload-select"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                Current Workload
              </label>
              <select
                id="workload-select"
                value={user.workloadLevel}
                disabled={savingAction}
                onChange={(e) =>
                  updateSchedulePrefs({
                    workloadLevel: e.target.value as WorkloadLevel,
                  })
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="light">Light Sprint (115% capacity)</option>
                <option value="normal">Normal Engineering (100%)</option>
                <option value="high">High / On-Call (65%)</option>
                <option value="crunch">Release Crunch (35% micro-mode)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="track-select"
                className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1"
              >
                Target Subsystem Focus
              </label>
              <select
                id="track-select"
                value={user.track}
                disabled={savingAction}
                onChange={(e) => updateSchedulePrefs({ track: e.target.value })}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
              >
                <option value="Ingestion Pipeline">Ingestion Pipeline</option>
                <option value="Consensus & State Store">Consensus & State Store</option>
                <option value="Telemetry Protocol">Telemetry Protocol</option>
                <option value="Deployment & Incident Runbooks">
                  Deployment & Incident Runbooks
                </option>
                <option value="Auth & Zero-Trust">Auth & Zero-Trust</option>
              </select>
            </div>
          </div>
        </section>

        {/* Primary Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Learning workspace sections"
          className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-px"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "roadmap"}
            onClick={() => setActiveTab("roadmap")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer ${
              activeTab === "roadmap"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <Compass className="h-4 w-4" aria-hidden="true" />
            Adaptive Learning Plan
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "study"}
            onClick={() => setActiveTab("study")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer ${
              activeTab === "study"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
            Study & Recall Lab
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "concepts"}
            onClick={() => setActiveTab("concepts")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer ${
              activeTab === "concepts"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <GitBranch className="h-4 w-4" aria-hidden="true" />
            Concepts & Dependencies
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "explore"}
            onClick={() => setActiveTab("explore")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer ${
              activeTab === "explore"
                ? "border-blue-600 text-blue-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileSearch className="h-4 w-4" aria-hidden="true" />
            System Knowledge Library ({topics.length})
          </button>
        </div>

        {/* TAB 1: ADAPTIVE LEARNING ROADMAP */}
        {activeTab === "roadmap" && plan && (
          <section aria-label="Personalized weekly learning roadmap" className="space-y-5">
            {plan.weeks.length === 0 ? (
              <div className="rounded-xl bg-white border border-slate-200 p-8 text-center">
                <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto mb-2" />
                <h2 className="text-lg font-semibold text-slate-900">
                  All Approved Modules Completed!
                </h2>
                <p className="text-sm text-slate-600 mt-1">
                  Explore the Knowledge Library to review reference materials or notes.
                </p>
              </div>
            ) : (
              plan.weeks.map((week) => {
                const pct = Math.min(
                  100,
                  Math.round((week.totalMinutes / Math.max(1, week.capacityMinutes)) * 100)
                );
                return (
                  <div
                    key={week.weekNumber}
                    className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-2xs"
                  >
                    <div className="bg-slate-50/80 border-b border-slate-200 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="text-sm font-semibold text-slate-900">
                            {week.label}
                          </span>
                          <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            {week.theme}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-600">
                        <span>
                          Planned: <strong className="text-slate-900">{week.totalMinutes}m</strong> /{" "}
                          {week.capacityMinutes}m capacity
                        </span>
                        <div className="w-24 h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pct > 100 ? "bg-amber-500" : "bg-blue-600"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {week.sessions.map((session: PlannedSession) => (
                        <div
                          key={session.id}
                          className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/60 transition"
                        >
                          <div className="space-y-1.5 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <CriticalityBadge tier={session.criticalityTier} />
                              <span className="text-xs font-medium text-slate-500">
                                {session.subsystem}
                              </span>
                              {session.isLockedCritical && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                                  <Lock className="h-3 w-3" aria-hidden="true" />
                                  Pinned Priority
                                </span>
                              )}
                              {session.sessionType === "reinforcement" && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                                  <Flame className="h-3 w-3" aria-hidden="true" />
                                  Spaced Recall
                                </span>
                              )}
                              <ProgressBadge status={session.progressStatus} />
                            </div>

                            <h3 className="text-sm sm:text-base font-semibold text-slate-900">
                              {session.topicTitle}
                            </h3>
                            <p className="text-xs text-slate-600">{session.reason}</p>
                            <p className="text-[11px] font-medium text-indigo-700">
                              {session.spacedReviewSchedule} · includes {session.assessmentMinutes}m assessment
                            </p>

                            {!session.prerequisitesMet && session.prerequisiteTitles.length > 0 && (
                              <p className="text-xs text-amber-700 flex items-center gap-1">
                                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                Recommended prerequisite: {session.prerequisiteTitles.join(", ")}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right">
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                                <Clock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                                {session.allocatedMinutes} min
                              </span>
                              {session.masteryScore > 0 && (
                                <p className="text-[11px] text-slate-500">
                                  Mastery: {session.masteryScore}%
                                </p>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => openTopicToStudy(session.topicId)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 transition cursor-pointer"
                            >
                              {session.sessionType === "reinforcement"
                                ? "Review Recall"
                                : session.progressStatus === "in_progress"
                                ? "Continue"
                                : "Start Module"}
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* TAB 2: STUDY & ACTIVE RECALL LAB */}
        {activeTab === "study" && selectedTopic && (
          <section
            aria-label="Focused module study lab"
            className="grid grid-cols-1 lg:grid-cols-12 gap-6"
          >
            {/* Sidebar Topic Switcher */}
            <aside className="lg:col-span-4 space-y-2">
              <div className="rounded-xl bg-white border border-slate-200 p-3">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-2 py-1">
                  Curriculum Sequence
                </h2>
                <div className="mt-1 space-y-1">
                  {topics.map((t) => {
                    const p = progressMap.get(t.id);
                    const isSelected = t.id === selectedTopic.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => openTopicToStudy(t.id)}
                        className={`w-full text-left rounded-lg px-3 py-2.5 transition cursor-pointer ${
                          isSelected
                            ? "bg-blue-50 border border-blue-200"
                            : "hover:bg-slate-50 border border-transparent"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 line-clamp-1">
                            {t.title}
                          </span>
                          {p?.status === "completed" && (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          )}
                          {p?.status === "needs_reinforcement" && (
                            <RefreshCw className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                          )}
                        </div>
                        <div className="flex items-center justify-between mt-1 text-[11px] text-slate-500">
                          <span>{t.subsystem}</span>
                          <span>{t.estimatedMinutes}m</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* Main Study Pane */}
            <div className="lg:col-span-8 space-y-5">
              <div className="rounded-xl bg-white border border-slate-200 p-6 shadow-2xs space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CriticalityBadge tier={selectedTopic.criticalityTier} />
                      <span className="text-xs font-medium text-slate-500">
                        {selectedTopic.subsystem} · {selectedTopic.estimatedMinutes} min
                      </span>
                      <ProgressBadge
                        status={progressMap.get(selectedTopic.id)?.status ?? "not_started"}
                      />
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">
                      {selectedTopic.title}
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      {selectedTopic.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={savingAction}
                    onClick={() =>
                      handleQuickProgressAction("complete", selectedTopic.id)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark Mastered
                  </button>
                </div>

                {/* Production Impact */}
                <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-800 flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 text-rose-600" aria-hidden="true" />
                    Why This Matters in Production
                  </h3>
                  <p className="mt-1 text-sm text-rose-950">
                    {selectedTopic.productionImpact}
                  </p>
                </div>

                {/* Key Takeaways */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">
                    Distilled Key Takeaways
                  </h3>
                  <ul className="space-y-1.5">
                    {selectedTopic.keyTakeaways.map((tk, i) => (
                      <li
                        key={i}
                        className="flex items-start gap-2 text-sm text-slate-700"
                      >
                        <CheckCircle2
                          className="h-4 w-4 text-blue-600 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>{tk}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Consolidated Materials */}
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2.5">
                    Consolidated Source Materials ({selectedTopic.materials.length})
                  </h3>
                  <div className="space-y-2.5">
                    {selectedTopic.materials.map((mat) => {
                      const isExpanded = expandedMaterialId === mat.id;
                      return (
                        <div
                          key={mat.id}
                          className="rounded-lg border border-slate-200 bg-slate-50/60 overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedMaterialId(isExpanded ? null : mat.id)
                            }
                            aria-expanded={isExpanded}
                            className="w-full text-left px-4 py-3 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-100/70 transition cursor-pointer"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <MaterialTypeBadge type={mat.materialType} />
                              <span className="text-sm font-medium text-slate-900">
                                {mat.title}
                              </span>
                              {mat.coverageRole === "primary" && (
                                <span className="rounded bg-blue-100 text-blue-800 px-1.5 py-0.5 text-[10px] font-semibold">
                                  CANONICAL
                                </span>
                              )}
                              {mat.coverageRole === "supplement" && (
                                <span className="rounded bg-emerald-100 text-emerald-800 px-1.5 py-0.5 text-[10px] font-semibold">
                                  SUPPLEMENT
                                </span>
                              )}
                              {mat.coverageRole === "legacy_overlap" && (
                                <span className="rounded bg-slate-200 text-slate-700 px-1.5 py-0.5 text-[10px] font-semibold">
                                  LEGACY OVERLAP
                                </span>
                              )}
                            </div>
                            <span className="text-xs font-mono text-slate-500">
                              {mat.eraYear} · {mat.estimatedMinutes}m
                            </span>
                          </button>
                          {isExpanded && (
                            <div className="px-4 pb-3.5 pt-1 border-t border-slate-200 bg-white text-xs text-slate-700 space-y-1.5">
                              <p className="font-mono text-[11px] text-slate-500">
                                Source file: {mat.filename}
                              </p>
                              <p className="text-sm text-slate-700 leading-relaxed">
                                {mat.summary}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Hands-On Exercise */}
                {selectedTopic.sampleExercise && (
                  <div className="rounded-xl bg-slate-900 text-slate-100 p-4">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
                      <Terminal className="h-4 w-4" aria-hidden="true" />
                      Hands-On On-the-Job Exercise
                    </h3>
                    <p className="mt-1.5 text-sm text-slate-200 font-mono leading-relaxed">
                      {selectedTopic.sampleExercise}
                    </p>
                  </div>
                )}

                {/* Active Recall / Reinforcement Quiz */}
                {selectedTopic.quizQuestions.length > 0 && (
                  <form
                    onSubmit={handleSubmitQuiz}
                    className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                        Reinforcement & Mastery Check
                      </h3>
                      {progressMap.get(selectedTopic.id)?.masteryScore ? (
                        <span className="text-xs font-semibold text-indigo-800">
                          Best Score: {progressMap.get(selectedTopic.id)?.masteryScore}%
                        </span>
                      ) : null}
                    </div>

                    {selectedTopic.quizQuestions.map((q, qIdx) => (
                      <fieldset key={q.id} className="space-y-2">
                        <legend className="text-sm font-medium text-slate-900">
                          {qIdx + 1}. {q.question}
                        </legend>
                        <div className="space-y-1.5">
                          {q.options.map((opt, optIdx) => (
                            <label
                              key={optIdx}
                              className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-xs sm:text-sm cursor-pointer transition ${
                                quizAnswers[qIdx] === optIdx
                                  ? "border-indigo-500 bg-white text-slate-900"
                                  : "border-slate-200 bg-white/80 text-slate-700 hover:bg-white"
                              }`}
                            >
                              <input
                                type="radio"
                                name={`quiz-${q.id}`}
                                checked={quizAnswers[qIdx] === optIdx}
                                onChange={() =>
                                  setQuizAnswers((prev) => ({
                                    ...prev,
                                    [qIdx]: optIdx,
                                  }))
                                }
                                className="mt-0.5 accent-indigo-600"
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                        {quizResult && (
                          <p className="text-xs text-indigo-900 bg-indigo-100/70 rounded px-2.5 py-1.5">
                            <strong>Explanation:</strong> {q.explanation}
                          </p>
                        )}
                      </fieldset>
                    ))}

                    {quizResult && (
                      <div
                        role="status"
                        className={`rounded-lg p-3 text-sm font-medium ${
                          quizResult.passed
                            ? "bg-emerald-100 text-emerald-900"
                            : "bg-amber-100 text-amber-900"
                        }`}
                      >
                        Score: {quizResult.score}% ({quizResult.correctCount}/
                        {quizResult.total}) —{" "}
                        {quizResult.passed
                          ? "Mastered! Spaced review scheduled."
                          : "Flagged for short reinforcement review in Week 1."}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        disabled={savingAction}
                        className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition cursor-pointer"
                      >
                        Verify Mastery & Log Progress
                      </button>
                      {progressMap.get(selectedTopic.id)?.status ===
                        "needs_reinforcement" && (
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickProgressAction("reinforce", selectedTopic.id)
                          }
                          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 transition cursor-pointer"
                        >
                          Complete Quick Reinforcement
                        </button>
                      )}
                    </div>
                  </form>
                )}

                {/* Personal Engineering Notes */}
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <label
                    htmlFor="learner-notes"
                    className="block text-sm font-semibold text-slate-900"
                  >
                    Your Engineering Notes & Local Commands
                  </label>
                  <textarea
                    id="learner-notes"
                    rows={3}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder="Capture CLI flags, Grafana dashboard links, or questions for your mentor..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={savingAction}
                    onClick={() => handleQuickProgressAction("note", selectedTopic.id)}
                    className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                  >
                    Save Notes
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2B: CONCEPTS, PREREQUISITES & DEPENDENCY MAP */}
        {activeTab === "concepts" && (
          <section aria-label="Concept dependency and prerequisite map" className="space-y-4">
            <div className="rounded-xl bg-white border border-slate-200 p-5">
              <h2 className="text-base font-semibold text-slate-900">
                Concept Relationships, Prerequisites & Practical Exercises
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Visualizes how foundational concepts unlock production-critical systems
                and operational runbooks. Click any prerequisite or module to jump right in.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {topics.map((topic) => {
                const prereqs = topic.prerequisiteIds
                  .map((pid) => topics.find((x) => x.id === pid))
                  .filter((x): x is TopicWithMaterials => Boolean(x));
                const unlocks = topics.filter((x) =>
                  x.prerequisiteIds.includes(topic.id)
                );
                return (
                  <article
                    key={topic.id}
                    className="rounded-xl bg-white border border-slate-200 p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <CriticalityBadge tier={topic.criticalityTier} />
                      <span className="text-xs font-mono text-slate-500">
                        {topic.estimatedMinutes}m study ·{" "}
                        {Math.max(5, topic.quizQuestions.length * 3)}m assessment
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {topic.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1">
                        {topic.description}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                        <span className="font-semibold text-slate-700 block mb-1">
                          Prerequisites ({prereqs.length})
                        </span>
                        {prereqs.length === 0 ? (
                          <span className="text-emerald-700 font-medium">
                            Entry-level (No prerequisites)
                          </span>
                        ) : (
                          <ul className="space-y-1">
                            {prereqs.map((pr) => (
                              <li key={pr.id}>
                                <button
                                  type="button"
                                  onClick={() => openTopicToStudy(pr.id)}
                                  className="text-blue-700 hover:underline text-left cursor-pointer"
                                >
                                  ← {pr.title}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="rounded-lg bg-slate-50 border border-slate-200 p-2.5">
                        <span className="font-semibold text-slate-700 block mb-1">
                          Unlocks ({unlocks.length})
                        </span>
                        {unlocks.length === 0 ? (
                          <span className="text-slate-500">Terminal specialization</span>
                        ) : (
                          <ul className="space-y-1">
                            {unlocks.map((un) => (
                              <li key={un.id}>
                                <button
                                  type="button"
                                  onClick={() => openTopicToStudy(un.id)}
                                  className="text-indigo-700 hover:underline text-left cursor-pointer"
                                >
                                  → {un.title}
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    {topic.sampleExercise && (
                      <div className="rounded-lg bg-slate-900 text-slate-200 px-3 py-2 text-[11px] font-mono">
                        <strong className="text-sky-400">Practical Exercise:</strong>{" "}
                        {topic.sampleExercise}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* TAB 3: KNOWLEDGE EXPLORER */}
        {activeTab === "explore" && (
          <section aria-label="Deduplicated system knowledge explorer" className="space-y-4">
            <div className="rounded-xl bg-white border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search
                  className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search topics and materials"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search subsystems, wire protocols, Raft, runbooks, sample code..."
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm text-slate-900"
                />
              </div>
              <select
                aria-label="Filter by subsystem"
                value={subsystemFilter}
                onChange={(e) => setSubsystemFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
              >
                {subsystems.map((s) => (
                  <option key={s} value={s}>
                    {s === "ALL" ? "All Subsystems" : s}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTopics.map((topic) => (
                <article
                  key={topic.id}
                  className="rounded-xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:border-blue-300 transition"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CriticalityBadge tier={topic.criticalityTier} />
                      <ProgressBadge
                        status={progressMap.get(topic.id)?.status ?? "not_started"}
                      />
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {topic.title}
                    </h3>
                    <p className="text-xs text-slate-600 line-clamp-2">
                      {topic.description}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {topic.materials.map((m) => (
                        <MaterialTypeBadge key={m.id} type={m.materialType} />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <span className="text-xs text-slate-500 flex items-center gap-1">
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      {topic.materials.length} linked sources · {topic.estimatedMinutes}m
                    </span>
                    <button
                      type="button"
                      onClick={() => openTopicToStudy(topic.id)}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
                    >
                      Open Module →
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
