"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Cpu,
  FilePlus2,
  GitMerge,
  Layers,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import type {
  AuditLogEntry,
  CriticalityTier,
  DuplicateCluster,
  DuplicateStatus,
  LearningPath,
  MaterialType,
  TopicStatus,
  TopicWithMaterials,
  TrainingMaterial,
  User,
  UserRole,
} from "@/lib/types";
import { CriticalityBadge, MaterialTypeBadge } from "./Badges";

interface LearnerSummary {
  user: User;
  readinessScore: number;
  productionCriticalCompleted: number;
  productionCriticalTotal: number;
  completedCount: number;
  totalTopics: number;
  totalMinutesSpent: number;
  avgMastery: number;
  reinforcementDueCount: number;
  estimatedWeeksToFirstPr: number;
}

interface AdminConsoleProps {
  currentUser: User;
  onLogout: () => void;
  onSwitchToLearner: () => void;
}

type AdminTab = "materials" | "duplicates" | "topics" | "progress" | "users";

export function AdminConsole({
  currentUser,
  onLogout,
  onSwitchToLearner,
}: AdminConsoleProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("materials");
  const [users, setUsers] = useState<User[]>([]);
  const [materials, setMaterials] = useState<TrainingMaterial[]>([]);
  const [topics, setTopics] = useState<TopicWithMaterials[]>([]);
  const [duplicates, setDuplicates] = useState<DuplicateCluster[]>([]);
  const [learningPaths, setLearningPaths] = useState<LearningPath[]>([]);
  const [learnerSummaries, setLearnerSummaries] = useState<LearnerSummary[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Upload state
  const [uploadMode, setUploadMode] = useState<"file" | "paste">("file");
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadTitle, setUploadTitle] = useState("");
  const [uploadEra, setUploadEra] = useState(2025);
  const [uploadSubsystem, setUploadSubsystem] = useState("Auto-Detect");
  const [uploadAuthor, setUploadAuthor] = useState(currentUser.name);
  const [uploadNotes, setUploadNotes] = useState("");
  const [pasteFilename, setPasteFilename] = useState("ring_buffer_notes.md");
  const [pasteContent, setPasteContent] = useState("");
  const [pasteType, setPasteType] = useState<MaterialType>("onenote");
  const [uploading, setUploading] = useState(false);

  // Material filter
  const [matFilter, setMatFilter] = useState<string>("ALL");

  // Topic edit modal/inline
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [topicDraft, setTopicDraft] = useState<{
    title: string;
    subsystem: string;
    criticalityTier: CriticalityTier;
    status: TopicStatus;
    estimatedMinutes: number;
    reinforcementPriority: number;
    description: string;
    prerequisiteIds: string[];
  } | null>(null);

  // Create user state
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserPassword, setNewUserPassword] = useState("Engineer!2026");
  const [newUserRole, setNewUserRole] = useState<UserRole>("engineer");
  const [newUserTeam, setNewUserTeam] = useState("Core Engineering");
  const [newUserTrack, setNewUserTrack] = useState("Ingestion Pipeline");
  const [newUserHours, setNewUserHours] = useState(6);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/overview");
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users);
        setMaterials(data.materials);
        setTopics(data.topics);
        setDuplicates(data.duplicates);
        setLearningPaths(data.learningPaths);
        setLearnerSummaries(data.learnerSummaries);
        setAuditLogs(data.auditLogs);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  function notify(msg: string) {
    setErrorMsg(null);
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg(null), 5000);
  }

  function fail(msg: string) {
    setStatusMsg(null);
    setErrorMsg(msg);
  }

  async function handleUploadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setUploading(true);
    setErrorMsg(null);
    try {
      let res: Response;
      if (uploadMode === "file") {
        if (selectedFiles.length === 0) {
          fail("Select one or more files (PDF, DOCX, PPTX, OneNote, Video, VTT, Code).");
          setUploading(false);
          return;
        }
        const form = new FormData();
        selectedFiles.forEach((f) => form.append("files", f));
        form.append("title", uploadTitle);
        form.append("eraYear", String(uploadEra));
        form.append("subsystem", uploadSubsystem);
        form.append("sourceAuthor", uploadAuthor);
        form.append("notes", uploadNotes);
        res = await fetch("/api/admin/materials", { method: "POST", body: form });
      } else {
        res = await fetch("/api/admin/materials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: uploadTitle,
            filename: pasteFilename,
            content: pasteContent,
            eraYear: uploadEra,
            subsystem: uploadSubsystem,
            sourceAuthor: uploadAuthor,
            materialType: pasteType,
          }),
        });
      }
      const data = await res.json();
      if (!res.ok) {
        fail(data.error ?? "Upload failed.");
        return;
      }
      setMaterials(data.materials);
      setDuplicates(data.duplicates);
      setTopics(data.topics);
      setSelectedFiles([]);
      setUploadTitle("");
      setUploadNotes("");
      setPasteContent("");
      notify(
        `AI analyzed ${data.createdCount} material(s): ${data.detectedDuplicatesCount} duplicate/overlap cluster(s) flagged, ${data.proposedTopicsCount} new topic(s) proposed.`
      );
      loadOverview();
    } catch {
      fail("Network error during upload & AI analysis.");
    } finally {
      setUploading(false);
    }
  }

  async function updateMaterial(
    materialId: string,
    patch: Partial<{
      subsystem: string;
      criticalityTier: CriticalityTier;
      isArchived: boolean;
      isCanonical: boolean;
    }>
  ) {
    const res = await fetch("/api/admin/materials", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ materialId, ...patch }),
    });
    if (res.ok) {
      const data = await res.json();
      setMaterials(data.materials);
      notify("Material metadata updated.");
    }
  }

  async function deleteMaterial(materialId: string) {
    const res = await fetch(`/api/admin/materials?id=${encodeURIComponent(materialId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const data = await res.json();
      setMaterials(data.materials);
      notify("Material removed from library.");
      loadOverview();
    }
  }

  async function resolveDuplicate(clusterId: string, status: DuplicateStatus) {
    const res = await fetch("/api/admin/duplicates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clusterId, status }),
    });
    if (res.ok) {
      const data = await res.json();
      setDuplicates(data.duplicates);
      notify(`Duplicate cluster resolved as "${status.replace("_", " ")}".`);
      loadOverview();
    }
  }

  function startEditTopic(t: TopicWithMaterials) {
    setEditingTopicId(t.id);
    setTopicDraft({
      title: t.title,
      subsystem: t.subsystem,
      criticalityTier: t.criticalityTier,
      status: t.status,
      estimatedMinutes: t.estimatedMinutes,
      reinforcementPriority: t.reinforcementPriority,
      description: t.description,
      prerequisiteIds: t.prerequisiteIds,
    });
  }

  async function saveTopicReview(topicId: string, overrideStatus?: TopicStatus) {
    const payload = topicDraft
      ? { topicId, ...topicDraft, status: overrideStatus ?? topicDraft.status }
      : { topicId, status: overrideStatus };
    const res = await fetch("/api/admin/topics", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      setTopics(data.topics);
      setLearningPaths(data.learningPaths);
      setEditingTopicId(null);
      setTopicDraft(null);
      notify("Topic review saved & learning path updated.");
    }
  }

  async function movePathItem(path: LearningPath, index: number, dir: -1 | 1) {
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= path.items.length) return;
    const reordered = [...path.items];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(nextIdx, 0, moved);

    const res = await fetch("/api/admin/topics", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pathId: path.id,
        items: reordered.map((it) => ({
          topicId: it.topicId,
          isMandatory: it.isMandatory,
          reinforcementIntervalDays: it.reinforcementIntervalDays,
        })),
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setLearningPaths(data.learningPaths);
      notify("Learning path order updated.");
    }
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newUserName,
        email: newUserEmail,
        password: newUserPassword,
        role: newUserRole,
        team: newUserTeam,
        track: newUserTrack,
        weeklyHours: newUserHours,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      fail(data.error ?? "Could not create user.");
      return;
    }
    setNewUserName("");
    setNewUserEmail("");
    notify(`Created ${data.user.role} account for ${data.user.name}.`);
    loadOverview();
  }

  async function updateUserAccount(
    userId: string,
    patch: Partial<{ role: UserRole; status: "active" | "disabled"; track: string }>
  ) {
    const res = await fetch("/api/admin/users", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, ...patch }),
    });
    const data = await res.json();
    if (!res.ok) {
      fail(data.error ?? "Failed to update user.");
      return;
    }
    notify(`Updated ${data.user.name} (${data.user.role} · ${data.user.status}).`);
    loadOverview();
  }

  const pendingDuplicatesCount = duplicates.filter(
    (d) => d.status === "pending_review"
  ).length;
  const proposedTopicsCount = topics.filter((t) => t.status === "ai_proposed").length;

  const filteredMaterials = useMemo(() => {
    if (matFilter === "ALL") return materials;
    if (matFilter === "ARCHIVED") return materials.filter((m) => m.isArchived);
    return materials.filter((m) => m.materialType === matFilter);
  }, [materials, matFilter]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-slate-950 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold tracking-tight">AegisForge Admin</span>
                <span className="rounded-md bg-indigo-500/20 border border-indigo-400/30 px-2 py-0.5 text-[11px] font-medium text-indigo-200">
                  Knowledge & Governance Console
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block">
                Signed in as {currentUser.name} ({currentUser.email})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onSwitchToLearner}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition cursor-pointer"
            >
              <BookOpen className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              Learner View
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main id="main-content" className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-7 space-y-6">
        {/* Top Admin KPIs */}
        <section aria-label="Corpus and cohort summary" className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">Training Materials</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">{materials.length}</p>
            <p className="text-[11px] text-slate-500 mt-1">
              {materials.filter((m) => m.isCanonical && !m.isArchived).length} canonical ·{" "}
              {materials.filter((m) => m.isArchived).length} archived
            </p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">Pending Duplicates</p>
            <p className="mt-1 text-2xl font-bold text-amber-700">
              {pendingDuplicatesCount}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {duplicates.length} total overlap clusters
            </p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">AI Topics Queue</p>
            <p className="mt-1 text-2xl font-bold text-indigo-700">
              {proposedTopicsCount}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {topics.filter((t) => t.status === "approved").length} approved topics
            </p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500">Active Engineers</p>
            <p className="mt-1 text-2xl font-bold text-slate-900">
              {learnerSummaries.length}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {users.filter((u) => u.role === "admin").length} admins
            </p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-4 col-span-2 lg:col-span-1">
            <p className="text-xs font-medium text-slate-500">Avg Cohort Readiness</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">
              {learnerSummaries.length > 0
                ? Math.round(
                    learnerSummaries.reduce((s, l) => s + l.readinessScore, 0) /
                      learnerSummaries.length
                  )
                : 0}
              %
            </p>
            <p className="text-[11px] text-slate-500 mt-1">production-weighted</p>
          </div>
        </section>

        {statusMsg && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-center gap-2"
          >
            <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Admin Navigation Tabs */}
        <nav
          aria-label="Admin management sections"
          className="flex flex-wrap gap-1.5 border-b border-slate-200 pb-px"
        >
          {[
            {
              id: "materials" as AdminTab,
              label: `Upload & Materials (${materials.length})`,
              icon: UploadCloud,
            },
            {
              id: "duplicates" as AdminTab,
              label: `Duplicate Content (${pendingDuplicatesCount} pending)`,
              icon: GitMerge,
            },
            {
              id: "topics" as AdminTab,
              label: `AI Topics & Paths (${proposedTopicsCount} new)`,
              icon: Layers,
            },
            {
              id: "progress" as AdminTab,
              label: "Learner Progress",
              icon: BarChart3,
            },
            {
              id: "users" as AdminTab,
              label: `Users & Roles (${users.length})`,
              icon: Users,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition cursor-pointer ${
                  active
                    ? "border-indigo-600 text-indigo-700"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </nav>

        {loading && materials.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            <Cpu className="h-6 w-6 animate-pulse mx-auto mb-2 text-indigo-600" />
            Loading admin data...
          </div>
        ) : null}

        {/* TAB 1: UPLOAD & ORGANIZE MATERIALS */}
        {activeTab === "materials" && (
          <div className="space-y-6">
            <form
              onSubmit={handleUploadSubmit}
              className="rounded-xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4 shadow-2xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                    <FilePlus2 className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                    Ingest & AI-Analyze Training Materials
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Supports PDF, Word (.docx), PowerPoint (.pptx), OneNote (.one/.html),
                    Video (.mp4/.webm), Transcripts (.vtt/.srt), and Sample Programs.
                  </p>
                </div>

                <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setUploadMode("file")}
                    className={`px-3 py-1.5 rounded-md cursor-pointer ${
                      uploadMode === "file"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600"
                    }`}
                  >
                    Upload File(s)
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMode("paste")}
                    className={`px-3 py-1.5 rounded-md cursor-pointer ${
                      uploadMode === "paste"
                        ? "bg-white text-slate-900 shadow-2xs"
                        : "text-slate-600"
                    }`}
                  >
                    Paste Text / Code
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label
                    htmlFor="mat-title"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Material Title {uploadMode === "file" ? "(optional for batch)" : "*"}
                  </label>
                  <input
                    id="mat-title"
                    type="text"
                    required={uploadMode === "paste"}
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    placeholder="e.g. Ring Buffer Failover Spec"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="mat-sub"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Subsystem
                  </label>
                  <select
                    id="mat-sub"
                    value={uploadSubsystem}
                    onChange={(e) => setUploadSubsystem(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="Auto-Detect">AI Auto-Detect</option>
                    <option value="Ingestion Pipeline">Ingestion Pipeline</option>
                    <option value="Consensus & State Store">Consensus & State Store</option>
                    <option value="Telemetry Protocol">Telemetry Protocol</option>
                    <option value="Auth & Zero-Trust">Auth & Zero-Trust</option>
                    <option value="Deployment & Incident Runbooks">
                      Deployment & Incident Runbooks
                    </option>
                    <option value="Legacy Mainframe Bridge">Legacy Mainframe Bridge</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="mat-era"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Era / Year Created
                  </label>
                  <input
                    id="mat-era"
                    type="number"
                    min={1990}
                    max={2030}
                    value={uploadEra}
                    onChange={(e) => setUploadEra(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="mat-author"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Original Author / Source
                  </label>
                  <input
                    id="mat-author"
                    type="text"
                    value={uploadAuthor}
                    onChange={(e) => setUploadAuthor(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {uploadMode === "file" ? (
                <div className="space-y-3">
                  <label
                    htmlFor="file-upload"
                    className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 text-center hover:border-indigo-400 transition cursor-pointer"
                  >
                    <UploadCloud className="h-7 w-7 text-indigo-600 mb-2" aria-hidden="true" />
                    <span className="text-sm font-medium text-slate-900">
                      Click to choose training files (multi-select supported)
                    </span>
                    <span className="text-xs text-slate-500 mt-1">
                      .pdf, .docx, .pptx, .one, .html, .mp4, .vtt, .srt, .py, .ts, .go, .c, .md
                    </span>
                    <input
                      id="file-upload"
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.ppt,.pptx,.one,.mht,.html,.htm,.mp4,.mov,.webm,.vtt,.srt,.txt,.md,.py,.ts,.tsx,.js,.jsx,.c,.cpp,.h,.go,.java,.rs,.sql,.json,.yaml,.yml"
                      onChange={(e) =>
                        setSelectedFiles(Array.from(e.target.files ?? []))
                      }
                      className="sr-only"
                    />
                  </label>
                  {selectedFiles.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {selectedFiles.map((f, i) => (
                        <span
                          key={i}
                          className="rounded-md bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-xs font-mono text-indigo-800"
                        >
                          {f.name} ({Math.max(1, Math.round(f.size / 1024))} KB)
                        </span>
                      ))}
                    </div>
                  )}
                  <input
                    type="text"
                    aria-label="Optional ingestion context notes"
                    value={uploadNotes}
                    onChange={(e) => setUploadNotes(e.target.value)}
                    placeholder="Optional notes or video description to help AI indexing..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="paste-fn"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Filename & Extension
                    </label>
                    <input
                      id="paste-fn"
                      type="text"
                      value={pasteFilename}
                      onChange={(e) => setPasteFilename(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="paste-type"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Material Format
                    </label>
                    <select
                      id="paste-type"
                      value={pasteType}
                      onChange={(e) => setPasteType(e.target.value as MaterialType)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                    >
                      <option value="onenote">OneNote Page</option>
                      <option value="pdf">PDF Text</option>
                      <option value="word">Word Doc</option>
                      <option value="presentation">Presentation Slides</option>
                      <option value="transcript">Transcript (VTT/SRT)</option>
                      <option value="code">Sample Program</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="paste-body"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Document Text, Transcript, or Sample Code *
                    </label>
                    <textarea
                      id="paste-body"
                      required
                      rows={4}
                      value={pasteContent}
                      onChange={(e) => setPasteContent(e.target.value)}
                      placeholder="Paste unstructured legacy documentation, OneNote notes, VTT transcript, or sample program..."
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 transition cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  {uploading ? "Extracting & Analyzing..." : "Upload & Run AI Analysis"}
                </button>
              </div>
            </form>

            {/* Material Catalog */}
            <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-2xs">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-slate-900">
                  Indexed Corpus Repository ({filteredMaterials.length})
                </h3>
                <select
                  aria-label="Filter materials by type"
                  value={matFilter}
                  onChange={(e) => setMatFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
                >
                  <option value="ALL">All Formats ({materials.length})</option>
                  <option value="pdf">PDFs</option>
                  <option value="word">Word Docs</option>
                  <option value="presentation">Presentations</option>
                  <option value="onenote">OneNote Pages</option>
                  <option value="video">Videos</option>
                  <option value="transcript">Transcripts</option>
                  <option value="code">Sample Programs</option>
                  <option value="ARCHIVED">Archived Duplicates</option>
                </select>
              </div>

              <div className="divide-y divide-slate-100">
                {filteredMaterials.map((mat) => (
                  <div
                    key={mat.id}
                    className={`p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                      mat.isArchived ? "bg-slate-50/80 opacity-75" : ""
                    }`}
                  >
                    <div className="space-y-1 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <MaterialTypeBadge type={mat.materialType} />
                        <CriticalityBadge tier={mat.criticalityTier} />
                        <span className="text-xs font-mono text-slate-500">
                          {mat.eraYear} · {mat.estimatedMinutes}m
                        </span>
                        {mat.isCanonical && !mat.isArchived && (
                          <span className="rounded bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                            CANONICAL
                          </span>
                        )}
                        {mat.isArchived && (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                            ARCHIVED DUPLICATE
                          </span>
                        )}
                      </div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        {mat.title}
                      </h4>
                      <p className="text-xs text-slate-600 line-clamp-2">
                        {mat.summary}
                      </p>
                      <p className="text-[11px] font-mono text-slate-400">
                        {mat.filename} · Subsystem: {mat.subsystem} · Author:{" "}
                        {mat.sourceAuthor}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <select
                        aria-label={`Change criticality for ${mat.title}`}
                        value={mat.criticalityTier}
                        onChange={(e) =>
                          updateMaterial(mat.id, {
                            criticalityTier: e.target.value as CriticalityTier,
                          })
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                      >
                        <option value="production_critical">Production-Critical</option>
                        <option value="foundational">Foundational</option>
                        <option value="core_architecture">Core Architecture</option>
                        <option value="operational">Operational</option>
                        <option value="legacy_reference">Legacy Reference</option>
                      </select>

                      <button
                        type="button"
                        onClick={() =>
                          updateMaterial(mat.id, { isArchived: !mat.isArchived })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        {mat.isArchived ? "Restore" : "Archive"}
                      </button>

                      <button
                        type="button"
                        onClick={() => deleteMaterial(mat.id)}
                        aria-label={`Delete ${mat.title}`}
                        className="inline-flex items-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: DUPLICATE & OVERLAP MANAGER */}
        {activeTab === "duplicates" && (
          <section aria-label="Duplicate and overlapping content review" className="space-y-4">
            {duplicates.map((dup) => (
              <article
                key={dup.id}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-4 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      {Math.round(dup.similarityScore * 100)}% Overlap ·{" "}
                      {dup.overlapType.replace("_", " ")}
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {dup.clusterTitle}
                    </h3>
                  </div>

                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      dup.status === "pending_review"
                        ? "bg-rose-50 text-rose-800 border border-rose-200"
                        : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    }`}
                  >
                    {dup.status.replace("_", " ").toUpperCase()}
                  </span>
                </div>

                {/* Side-by-side comparison */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                        Canonical / Primary Candidate
                      </span>
                      {dup.primaryMaterial && (
                        <MaterialTypeBadge type={dup.primaryMaterial.materialType} />
                      )}
                    </div>
                    <p className="text-sm font-semibold text-slate-900">
                      {dup.primaryMaterial?.title ?? dup.primaryMaterialId}
                    </p>
                    <p className="text-xs text-slate-600 line-clamp-2">
                      {dup.primaryMaterial?.summary}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500">
                      {dup.primaryMaterial?.eraYear} · {dup.primaryMaterial?.filename}
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
                        Overlapping / Duplicate Artifact
                      </span>
                      {dup.duplicateMaterial && (
                        <MaterialTypeBadge type={dup.duplicateMaterial.materialType} />
                      )}
                    </div>
                    <p className="text-sm font-semibold text-slate-900">
                      {dup.duplicateMaterial?.title ?? dup.duplicateMaterialId}
                    </p>
                    <p className="text-xs text-slate-600 line-clamp-2">
                      {dup.duplicateMaterial?.summary}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500">
                      {dup.duplicateMaterial?.eraYear} · {dup.duplicateMaterial?.filename}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg bg-indigo-50/70 border border-indigo-200 p-3 text-xs text-indigo-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <strong>AI Recommendation:</strong> {dup.aiRecommendation}
                  </div>
                  <div className="flex flex-wrap gap-1 shrink-0">
                    {dup.sharedConcepts.slice(0, 4).map((c) => (
                      <span
                        key={c}
                        className="rounded bg-white px-2 py-0.5 text-[11px] font-mono text-indigo-700 border border-indigo-200"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => resolveDuplicate(dup.id, "merged_canonical")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    <GitMerge className="h-3.5 w-3.5" aria-hidden="true" />
                    Merge & Archive Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => resolveDuplicate(dup.id, "linked_supplement")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                  >
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Keep Linked as Supplement
                  </button>
                  <button
                    type="button"
                    onClick={() => resolveDuplicate(dup.id, "marked_legacy")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark Older as Legacy
                  </button>
                  <button
                    type="button"
                    onClick={() => resolveDuplicate(dup.id, "dismissed")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}

        {/* TAB 3: AI TOPICS & LEARNING PATHS */}
        {activeTab === "topics" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 space-y-3" aria-label="AI generated topics review">
              <h2 className="text-sm font-semibold text-slate-900">
                AI-Generated & Curated Topics ({topics.length})
              </h2>

              {topics.map((t) => {
                const isEditing = editingTopicId === t.id && topicDraft;
                return (
                  <div
                    key={t.id}
                    className={`rounded-xl bg-white border p-4 space-y-3 ${
                      t.status === "ai_proposed"
                        ? "border-indigo-300 ring-1 ring-indigo-100"
                        : "border-slate-200"
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-3">
                        <input
                          type="text"
                          aria-label="Topic title"
                          value={topicDraft.title}
                          onChange={(e) =>
                            setTopicDraft({ ...topicDraft, title: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold"
                        />
                        <textarea
                          rows={2}
                          aria-label="Topic description"
                          value={topicDraft.description}
                          onChange={(e) =>
                            setTopicDraft({ ...topicDraft, description: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                        />
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <select
                            aria-label="Criticality tier"
                            value={topicDraft.criticalityTier}
                            onChange={(e) =>
                              setTopicDraft({
                                ...topicDraft,
                                criticalityTier: e.target.value as CriticalityTier,
                              })
                            }
                            className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                          >
                            <option value="production_critical">Production-Critical</option>
                            <option value="foundational">Foundational</option>
                            <option value="core_architecture">Core Architecture</option>
                            <option value="operational">Operational</option>
                            <option value="legacy_reference">Legacy Reference</option>
                          </select>
                          <select
                            aria-label="Topic status"
                            value={topicDraft.status}
                            onChange={(e) =>
                              setTopicDraft({
                                ...topicDraft,
                                status: e.target.value as TopicStatus,
                              })
                            }
                            className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                          >
                            <option value="approved">Approved</option>
                            <option value="ai_proposed">AI Proposed</option>
                            <option value="needs_revision">Needs Revision</option>
                            <option value="archived">Archived</option>
                          </select>
                          <input
                            type="number"
                            aria-label="Estimated minutes"
                            min={5}
                            max={180}
                            value={topicDraft.estimatedMinutes}
                            onChange={(e) =>
                              setTopicDraft({
                                ...topicDraft,
                                estimatedMinutes: Number(e.target.value),
                              })
                            }
                            className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                          />
                          <input
                            type="number"
                            aria-label="Reinforcement priority"
                            min={1}
                            max={10}
                            value={topicDraft.reinforcementPriority}
                            onChange={(e) =>
                              setTopicDraft({
                                ...topicDraft,
                                reinforcementPriority: Number(e.target.value),
                              })
                            }
                            className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <span className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Prerequisites / Dependencies
                          </span>
                          <div className="flex flex-wrap gap-1.5">
                            {topics
                              .filter((other) => other.id !== t.id)
                              .map((other) => {
                                const selected = topicDraft.prerequisiteIds.includes(
                                  other.id
                                );
                                return (
                                  <button
                                    key={other.id}
                                    type="button"
                                    onClick={() =>
                                      setTopicDraft({
                                        ...topicDraft,
                                        prerequisiteIds: selected
                                          ? topicDraft.prerequisiteIds.filter(
                                              (id) => id !== other.id
                                            )
                                          : [...topicDraft.prerequisiteIds, other.id],
                                      })
                                    }
                                    className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer transition ${
                                      selected
                                        ? "bg-indigo-50 border-indigo-300 text-indigo-800"
                                        : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                                    }`}
                                  >
                                    {selected ? "✓ " : "+ "}
                                    {other.title}
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => saveTopicReview(t.id)}
                            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                          >
                            Save Review
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingTopicId(null);
                              setTopicDraft(null);
                            }}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <CriticalityBadge tier={t.criticalityTier} />
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                t.status === "approved"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : t.status === "ai_proposed"
                                  ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {t.status.replace("_", " ").toUpperCase()}
                            </span>
                            <span className="text-xs text-slate-500">
                              {t.subsystem} · {t.estimatedMinutes}m · Recall{" "}
                              {t.reinforcementPriority}/10
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {t.status === "ai_proposed" && (
                              <button
                                type="button"
                                onClick={() => saveTopicReview(t.id, "approved")}
                                className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                              >
                                Approve
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => startEditTopic(t)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                            >
                              Edit
                            </button>
                          </div>
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          {t.title}
                        </h3>
                        <p className="text-xs text-slate-600">{t.description}</p>
                        <div className="flex flex-wrap gap-3 text-[11px] text-slate-500">
                          <span>
                            Linked materials: {t.materials.map((m) => m.filename).join(", ") || "None"}
                          </span>
                          <span>
                            Prerequisites:{" "}
                            {t.prerequisiteIds.length > 0
                              ? t.prerequisiteIds
                                  .map((pid) => topics.find((x) => x.id === pid)?.title ?? pid)
                                  .join(", ")
                              : "Entry-level"}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </section>

            {/* Learning Paths Sequencer */}
            <aside className="lg:col-span-5 space-y-4" aria-label="Learning path sequencer">
              <h2 className="text-sm font-semibold text-slate-900">
                Curated Learning Paths ({learningPaths.length})
              </h2>
              {learningPaths.map((path) => (
                <div
                  key={path.id}
                  className="rounded-xl bg-white border border-slate-200 p-4 space-y-3"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {path.title}
                      </h3>
                      {path.isDefault && (
                        <span className="rounded bg-blue-50 border border-blue-200 px-2 py-0.5 text-[10px] font-semibold text-blue-700">
                          DEFAULT PATH
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-1">{path.description}</p>
                  </div>

                  <ol className="space-y-1.5">
                    {path.items.map((item, idx) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-slate-400 mr-2">
                            {idx + 1}.
                          </span>
                          <span className="font-medium text-slate-900 truncate">
                            {item.topic?.title ?? item.topicId}
                          </span>
                          <p className="text-[11px] text-slate-500 ml-5">
                            {item.isMandatory ? "Mandatory" : "Optional"} · Recall every{" "}
                            {item.reinforcementIntervalDays}d
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label={`Move ${item.topic?.title} up`}
                            disabled={idx === 0}
                            onClick={() => movePathItem(path, idx, -1)}
                            className="p-1 rounded border border-slate-200 bg-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${item.topic?.title} down`}
                            disabled={idx === path.items.length - 1}
                            onClick={() => movePathItem(path, idx, 1)}
                            className="p-1 rounded border border-slate-200 bg-white disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </aside>
          </div>
        )}

        {/* TAB 4: TRACK LEARNER PROGRESS */}
        {activeTab === "progress" && (
          <section aria-label="Learner onboarding progress tracking" className="space-y-4">
            <div className="rounded-xl bg-white border border-slate-200 overflow-x-auto shadow-2xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Engineer</th>
                    <th className="py-3 px-4">Track & Workload</th>
                    <th className="py-3 px-4">Readiness</th>
                    <th className="py-3 px-4">Critical Modules</th>
                    <th className="py-3 px-4">Avg Mastery</th>
                    <th className="py-3 px-4">Study Logged</th>
                    <th className="py-3 px-4">Recall Due</th>
                    <th className="py-3 px-4">Est. First PR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {learnerSummaries.map((ls) => (
                    <tr key={ls.user.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">
                          {ls.user.name}
                        </div>
                        <div className="text-xs text-slate-500">
                          {ls.user.email} · {ls.user.team}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="text-xs font-medium text-slate-800">
                          {ls.user.track}
                        </div>
                        <div className="text-xs text-slate-500">
                          {ls.user.weeklyHours}h/wk ·{" "}
                          <span className="uppercase font-semibold">
                            {ls.user.workloadLevel}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <div className="w-20 h-2 rounded-full bg-slate-200 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-blue-600"
                              style={{ width: `${ls.readinessScore}%` }}
                            />
                          </div>
                          <span className="text-xs font-bold text-slate-900">
                            {ls.readinessScore}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-800">
                        {ls.productionCriticalCompleted} / {ls.productionCriticalTotal}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-slate-700">
                        {ls.avgMastery}%
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600">
                        {ls.totalMinutesSpent} min
                      </td>
                      <td className="py-3.5 px-4">
                        {ls.reinforcementDueCount > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-xs font-medium text-amber-800">
                            <RefreshCw className="h-3 w-3" />
                            {ls.reinforcementDueCount} due
                          </span>
                        ) : (
                          <span className="text-xs text-emerald-700 font-medium">
                            On track
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-semibold text-slate-800">
                        Week {ls.estimatedWeeksToFirstPr}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 5: USERS, ROLES & AUDIT LOG */}
        {activeTab === "users" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-5">
              {/* Create User Form */}
              <form
                onSubmit={handleCreateUser}
                className="rounded-xl bg-white border border-slate-200 p-5 space-y-3 shadow-2xs"
              >
                <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <UserPlus className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  Provision Engineer or Admin Account
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    aria-label="Full name"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Full Name"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="email"
                    required
                    aria-label="Work email"
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="email@aegiscore.dev"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    type="password"
                    required
                    minLength={8}
                    aria-label="Initial password"
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    placeholder="Initial password"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <select
                    aria-label="Role"
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="engineer">Role: Engineer</option>
                    <option value="admin">Role: Administrator</option>
                  </select>
                  <input
                    type="text"
                    aria-label="Team"
                    value={newUserTeam}
                    onChange={(e) => setNewUserTeam(e.target.value)}
                    placeholder="Team"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <div className="flex gap-2">
                    <input
                      type="text"
                      aria-label="Track"
                      value={newUserTrack}
                      onChange={(e) => setNewUserTrack(e.target.value)}
                      placeholder="Track"
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <input
                      type="number"
                      aria-label="Weekly hours"
                      min={1}
                      max={30}
                      value={newUserHours}
                      onChange={(e) => setNewUserHours(Number(e.target.value))}
                      className="w-16 rounded-lg border border-slate-300 px-2 py-2 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Create User
                </button>
              </form>

              {/* Users List */}
              <div className="rounded-xl bg-white border border-slate-200 divide-y divide-slate-100 shadow-2xs">
                {users.map((u) => (
                  <div
                    key={u.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {u.name}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            u.role === "admin"
                              ? "bg-indigo-100 text-indigo-800"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {u.role}
                        </span>
                        {u.status === "disabled" && (
                          <span className="rounded-full bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-semibold">
                            DISABLED
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {u.email} · {u.team} · Track: {u.track} ({u.weeklyHours}h/wk)
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Role for ${u.name}`}
                        value={u.role}
                        disabled={u.id === currentUser.id}
                        onChange={(e) =>
                          updateUserAccount(u.id, { role: e.target.value as UserRole })
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium disabled:opacity-50"
                      >
                        <option value="engineer">Engineer</option>
                        <option value="admin">Admin</option>
                      </select>

                      <button
                        type="button"
                        disabled={u.id === currentUser.id}
                        onClick={() =>
                          updateUserAccount(u.id, {
                            status: u.status === "active" ? "disabled" : "active",
                          })
                        }
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-40 cursor-pointer ${
                          u.status === "active"
                            ? "border-rose-200 text-rose-700 hover:bg-rose-50"
                            : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                        }`}
                      >
                        {u.status === "active" ? "Disable" : "Activate"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Security & Governance Audit Log */}
            <aside className="lg:col-span-4 rounded-xl bg-white border border-slate-200 p-4 h-fit shadow-2xs">
              <h2 className="text-sm font-semibold text-slate-900 mb-3">
                Governance & Activity Log
              </h2>
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-800">
                        {log.actorName}
                      </span>
                      <span className="font-mono text-indigo-700">{log.action}</span>
                    </div>
                    <p className="text-slate-600 mt-1">{log.details}</p>
                    <p className="text-[10px] text-slate-400 mt-1 font-mono">
                      {new Date(log.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
