export type UserRole = "engineer" | "admin";

export type WorkloadLevel = "light" | "normal" | "high" | "crunch";

export type ExperienceLevel = "novice" | "intermediate" | "transfer";

export type MaterialType =
  | "pdf"
  | "word"
  | "presentation"
  | "onenote"
  | "video"
  | "transcript"
  | "code";

export type CriticalityTier =
  | "production_critical"
  | "foundational"
  | "core_architecture"
  | "operational"
  | "legacy_reference";

export type DuplicateStatus =
  | "pending_review"
  | "merged_canonical"
  | "linked_supplement"
  | "marked_legacy"
  | "dismissed";

export type OverlapType =
  | "exact_duplicate"
  | "near_duplicate"
  | "cross_format_overlap"
  | "superseded_version";

export type TopicStatus = "ai_proposed" | "approved" | "needs_revision" | "archived";

export type ProgressStatus =
  | "not_started"
  | "in_progress"
  | "completed"
  | "needs_reinforcement";

export interface User {
  id: string;
  username: string;
  email: string;
  name: string;
  role: UserRole;
  team: string;
  track: string;
  status: "active" | "disabled";
  weeklyHours: number;
  initialRampWeeks: number;
  initialWeeklyHours: number;
  ongoingWeeklyHours: number;
  workloadLevel: WorkloadLevel;
  experienceLevel: ExperienceLevel;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface TrainingMaterial {
  id: string;
  title: string;
  filename: string;
  materialType: MaterialType;
  formatExt: string;
  subsystem: string;
  eraYear: number;
  sourceAuthor: string;
  fileSizeBytes: number;
  contentHash: string;
  extractedText: string;
  summary: string;
  keyConcepts: string[];
  estimatedMinutes: number;
  criticalityScore: number;
  criticalityTier: CriticalityTier;
  duplicateOfId: string | null;
  isCanonical: boolean;
  isArchived: boolean;
  analysisStatus: "analyzed" | "pending" | "error";
  uploadedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Topic {
  id: string;
  slug: string;
  title: string;
  subsystem: string;
  description: string;
  criticalityTier: CriticalityTier;
  criticalityScore: number;
  reinforcementPriority: number; // 1-10
  estimatedMinutes: number;
  prerequisiteIds: string[];
  status: TopicStatus;
  orderIndex: number;
  keyTakeaways: string[];
  productionImpact: string;
  sampleExercise: string;
  quizQuestions: QuizQuestion[];
  createdAt: string;
  updatedAt: string;
}

export interface TopicWithMaterials extends Topic {
  materials: Array<{
    id: string;
    title: string;
    filename: string;
    materialType: MaterialType;
    eraYear: number;
    estimatedMinutes: number;
    isCanonical: boolean;
    isArchived: boolean;
    coverageRole: "primary" | "supplement" | "legacy_overlap";
    relevanceScore: number;
    summary: string;
  }>;
}

export interface DuplicateCluster {
  id: string;
  clusterTitle: string;
  primaryMaterialId: string;
  duplicateMaterialId: string;
  similarityScore: number;
  overlapType: OverlapType;
  sharedConcepts: string[];
  aiRecommendation: string;
  status: DuplicateStatus;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
  primaryMaterial?: TrainingMaterial;
  duplicateMaterial?: TrainingMaterial;
}

export interface LearnerProgressRecord {
  id: string;
  userId: string;
  topicId: string;
  status: ProgressStatus;
  masteryScore: number;
  timeSpentMinutes: number;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  reviewCount: number;
  notes: string;
  updatedAt: string;
}

export interface PlannedSession {
  id: string;
  topicId: string;
  topicTitle: string;
  subsystem: string;
  criticalityTier: CriticalityTier;
  phase: "initial_ramp" | "on_the_job" | "reinforcement";
  sessionType: "quick_start" | "core" | "reinforcement" | "hands_on_lab" | "micro_dive";
  plannedWeek: number;
  weekLabel: string;
  allocatedMinutes: number;
  assessmentMinutes: number;
  spacedReviewSchedule: string;
  reason: string;
  isLockedCritical: boolean;
  progressStatus: ProgressStatus;
  masteryScore: number;
  prerequisitesMet: boolean;
  prerequisiteTitles: string[];
}

export interface AdaptivePlanSummary {
  weeklyHours: number;
  initialRampWeeks: number;
  initialWeeklyHours: number;
  ongoingWeeklyHours: number;
  workloadLevel: WorkloadLevel;
  effectiveWeeklyMinutes: number;
  effectiveOngoingMinutes: number;
  fullCorpusRawMinutes: number;
  fullPathEstimatedMinutes: number;
  readinessScore: number;
  productionCriticalTotal: number;
  productionCriticalCompleted: number;
  deferredTopicsCount: number;
  estimatedWeeksToFirstPr: number;
  estimatedTotalWeeks: number;
  reinforcementDueCount: number;
  deduplicatedHoursSaved: number;
  sessions: PlannedSession[];
  weeks: Array<{
    weekNumber: number;
    label: string;
    phase: "initial_ramp" | "on_the_job";
    theme: string;
    totalMinutes: number;
    capacityMinutes: number;
    sessions: PlannedSession[];
  }>;
}

export interface LearningPath {
  id: string;
  title: string;
  track: string;
  description: string;
  targetRole: string;
  isDefault: boolean;
  status: "active" | "draft" | "archived";
  createdBy: string;
  createdAt: string;
  items: Array<{
    id: string;
    topicId: string;
    orderIndex: number;
    isMandatory: boolean;
    reinforcementIntervalDays: number;
    topic?: Topic;
  }>;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  actorName: string;
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}
