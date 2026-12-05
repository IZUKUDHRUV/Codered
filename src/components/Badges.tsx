"use client";

import {
  AlertTriangle,
  Archive,
  BookOpen,
  CheckCircle2,
  Clock,
  Code2,
  FileSpreadsheet,
  FileText,
  Film,
  Layers,
  NotebookPen,
  Presentation,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import type { CriticalityTier, MaterialType, ProgressStatus } from "@/lib/types";

export function CriticalityBadge({ tier }: { tier: CriticalityTier }) {
  const config: Record<
    CriticalityTier,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    production_critical: {
      label: "Production-Critical",
      classes: "bg-rose-50 text-rose-800 border-rose-200",
      icon: <ShieldAlert className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />,
    },
    foundational: {
      label: "Foundational",
      classes: "bg-indigo-50 text-indigo-800 border-indigo-200",
      icon: <Layers className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />,
    },
    core_architecture: {
      label: "Core Architecture",
      classes: "bg-sky-50 text-sky-800 border-sky-200",
      icon: <BookOpen className="h-3.5 w-3.5 text-sky-600" aria-hidden="true" />,
    },
    operational: {
      label: "Operational Runbook",
      classes: "bg-amber-50 text-amber-800 border-amber-200",
      icon: <AlertTriangle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />,
    },
    legacy_reference: {
      label: "Legacy Reference",
      classes: "bg-slate-100 text-slate-600 border-slate-200",
      icon: <Archive className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />,
    },
  };

  const item = config[tier] ?? config.core_architecture;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${item.classes}`}
    >
      {item.icon}
      {item.label}
    </span>
  );
}

export function MaterialTypeBadge({ type }: { type: MaterialType }) {
  const config: Record<
    MaterialType,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    pdf: {
      label: "PDF",
      classes: "bg-red-50 text-red-700 border-red-200",
      icon: <FileText className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    word: {
      label: "Word Doc",
      classes: "bg-blue-50 text-blue-700 border-blue-200",
      icon: <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    presentation: {
      label: "Slides",
      classes: "bg-orange-50 text-orange-700 border-orange-200",
      icon: <Presentation className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    onenote: {
      label: "OneNote",
      classes: "bg-purple-50 text-purple-700 border-purple-200",
      icon: <NotebookPen className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    video: {
      label: "Video",
      classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
      icon: <Film className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    transcript: {
      label: "Transcript",
      classes: "bg-teal-50 text-teal-700 border-teal-200",
      icon: <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    code: {
      label: "Sample Code",
      classes: "bg-slate-800 text-slate-100 border-slate-700 font-mono",
      icon: <Code2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  };

  const item = config[type] ?? config.word;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium ${item.classes}`}
    >
      {item.icon}
      {item.label}
    </span>
  );
}

export function ProgressBadge({ status }: { status: ProgressStatus }) {
  if (status === "completed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Mastered
      </span>
    );
  }
  if (status === "needs_reinforcement") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 border border-amber-200">
        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
        Reinforcement Due
      </span>
    );
  }
  if (status === "in_progress") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700 border border-blue-200">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        In Progress
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 border border-slate-200">
      Not Started
    </span>
  );
}
