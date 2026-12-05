import type {
  AdaptivePlanSummary,
  CriticalityTier,
  LearnerProgressRecord,
  PlannedSession,
  Topic,
  TrainingMaterial,
  User,
  WorkloadLevel,
} from "./types";

const WORKLOAD_MULTIPLIER: Record<WorkloadLevel, number> = {
  light: 1.15,
  normal: 1.0,
  high: 0.65,
  crunch: 0.35,
};

const TIER_PRIORITY_WEIGHT: Record<CriticalityTier, number> = {
  production_critical: 1000,
  foundational: 800,
  core_architecture: 550,
  operational: 400,
  legacy_reference: 150,
};

function getAssessmentMinutes(topic: Topic): number {
  const qCount = Math.max(1, topic.quizQuestions.length);
  return Math.max(5, qCount * 3);
}

function getSpacedReviewLabel(tier: CriticalityTier): string {
  if (tier === "production_critical") return "Assess + Spaced Recall (+3d, +7d, +21d)";
  if (tier === "foundational") return "Assess + Spaced Recall (+5d, +14d)";
  if (tier === "legacy_reference") return "Optional reference check";
  return "Assess + Spaced Recall (+7d, +21d)";
}

export function generateAdaptiveLearningPlan(
  user: User,
  topics: Topic[],
  progressRows: LearnerProgressRecord[],
  materials: TrainingMaterial[]
): AdaptivePlanSummary {
  const activeTopics = topics.filter((t) => t.status === "approved");
  const progressMap = new Map<string, LearnerProgressRecord>();
  for (const row of progressRows) {
    progressMap.set(row.topicId, row);
  }

  const multiplier = WORKLOAD_MULTIPLIER[user.workloadLevel] ?? 1.0;
  const initialRampWeeks = Math.max(1, Math.min(12, user.initialRampWeeks || 3));
  const initialWeeklyHours = Math.max(
    1,
    Math.min(35, user.initialWeeklyHours || user.weeklyHours || 6)
  );
  const ongoingWeeklyHours = Math.max(1, Math.min(25, user.ongoingWeeklyHours || 3));

  const effectiveWeeklyMinutes = Math.max(
    45,
    Math.round(initialWeeklyHours * 60 * multiplier)
  );
  const effectiveOngoingMinutes = Math.max(
    45,
    Math.round(ongoingWeeklyHours * 60 * multiplier)
  );

  const experienceFactor =
    user.experienceLevel === "transfer"
      ? 0.75
      : user.experienceLevel === "intermediate"
      ? 0.88
      : 1.0;

  // Estimate complete duration across raw vs deduplicated comprehensive path
  const fullCorpusRawMinutes = materials.reduce(
    (sum, m) => sum + m.estimatedMinutes,
    0
  );
  const fullPathEstimatedMinutes = activeTopics.reduce((sum, t) => {
    const study = Math.max(15, Math.round(t.estimatedMinutes * experienceFactor));
    return sum + study + getAssessmentMinutes(t);
  }, 0);

  const deduplicatedMinutesSaved = materials
    .filter((m) => m.isArchived || m.duplicateOfId !== null)
    .reduce((acc, m) => acc + m.estimatedMinutes, 0);

  const completedIds = new Set(
    activeTopics
      .filter((t) => progressMap.get(t.id)?.status === "completed")
      .map((t) => t.id)
  );

  // Build topological + criticality-weighted ordering
  const topicById = new Map(activeTopics.map((t) => [t.id, t]));
  const remaining = new Set(activeTopics.map((t) => t.id));
  const ordered: Topic[] = [];

  while (remaining.size > 0) {
    const ready: Topic[] = [];
    for (const id of remaining) {
      const topic = topicById.get(id)!;
      const unmet = topic.prerequisiteIds.filter(
        (pid) => remaining.has(pid) && topicById.has(pid)
      );
      if (unmet.length === 0) {
        ready.push(topic);
      }
    }

    const pool =
      ready.length > 0
        ? ready
        : Array.from(remaining).map((id) => topicById.get(id)!);

    pool.sort((a, b) => {
      const trackWord = user.track.toLowerCase().split(" ")[0] ?? "";
      const trackBoostA =
        trackWord && a.subsystem.toLowerCase().includes(trackWord) ? 80 : 0;
      const trackBoostB =
        trackWord && b.subsystem.toLowerCase().includes(trackWord) ? 80 : 0;
      const scoreA =
        TIER_PRIORITY_WEIGHT[a.criticalityTier] +
        a.criticalityScore +
        trackBoostA -
        a.orderIndex * 2;
      const scoreB =
        TIER_PRIORITY_WEIGHT[b.criticalityTier] +
        b.criticalityScore +
        trackBoostB -
        b.orderIndex * 2;
      return scoreB - scoreA;
    });

    const chosen = pool[0];
    ordered.push(chosen);
    remaining.delete(chosen.id);
  }

  const nowMs = Date.now();
  const sessions: PlannedSession[] = [];

  // 1. Schedule active reinforcement checkpoints in Week 1 for completed topics due for review
  let reinforcementDueCount = 0;
  for (const topic of ordered) {
    const prog = progressMap.get(topic.id);
    if (!prog) continue;
    const isDue =
      prog.status === "needs_reinforcement" ||
      (prog.status === "completed" &&
        (prog.masteryScore < 85 ||
          (prog.nextReviewAt && new Date(prog.nextReviewAt).getTime() <= nowMs)));

    if (isDue) {
      reinforcementDueCount += 1;
      sessions.push({
        id: `reinf-${topic.id}`,
        topicId: topic.id,
        topicTitle: `${topic.title} (Spaced Recall)`,
        subsystem: topic.subsystem,
        criticalityTier: topic.criticalityTier,
        phase: "reinforcement",
        sessionType: "reinforcement",
        plannedWeek: 1,
        weekLabel: "Week 1 (Initial Ramp)",
        allocatedMinutes: 15,
        assessmentMinutes: 5,
        spacedReviewSchedule: "Active recall check due now",
        reason:
          prog.masteryScore < 85
            ? `Mastery at ${prog.masteryScore}% — 15m active recall checkpoint to lock in production invariants.`
            : "Scheduled spaced-repetition check to keep critical system concepts sharp.",
        isLockedCritical: topic.criticalityTier === "production_critical",
        progressStatus: prog.status,
        masteryScore: prog.masteryScore,
        prerequisitesMet: true,
        prerequisiteTitles: [],
      });
    }
  }

  // Helper to get capacity of any week N
  const capacityForWeek = (w: number) =>
    w <= initialRampWeeks ? effectiveWeeklyMinutes : effectiveOngoingMinutes;

  // 2. Pack uncompleted topics into Phase 1 (Initial Ramp) vs Phase 2 (Deferred On-the-Job)
  const weekBuckets = new Map<number, number>();
  const week1Used = sessions.reduce((sum, s) => sum + s.allocatedMinutes, 0);
  weekBuckets.set(1, week1Used);

  let deferredTopicsCount = 0;

  for (const topic of ordered) {
    const prog = progressMap.get(topic.id);
    const status = prog?.status ?? "not_started";
    if (status === "completed" || status === "needs_reinforcement") {
      continue;
    }

    const prereqTitles = topic.prerequisiteIds
      .map((pid) => topicById.get(pid)?.title)
      .filter((t): t is string => Boolean(t));
    const prerequisitesMet = topic.prerequisiteIds.every(
      (pid) => completedIds.has(pid) || !topicById.has(pid)
    );

    const studyMinutes = Math.max(
      15,
      Math.round(topic.estimatedMinutes * experienceFactor)
    );
    const assessMinutes = getAssessmentMinutes(topic);
    const totalMinutes = studyMinutes + assessMinutes;

    const isCriticalOrFoundational =
      topic.criticalityTier === "production_critical" ||
      topic.criticalityTier === "foundational";

    let targetWeek = 1;
    if (isCriticalOrFoundational) {
      // Maximize critical & foundational topics inside the initial ramp window
      while (
        (weekBuckets.get(targetWeek) ?? 0) + Math.min(totalMinutes, 35) >
          capacityForWeek(targetWeek) * 1.15 &&
        targetWeek < 20
      ) {
        targetWeek += 1;
      }
    } else {
      // Intelligently defer less essential / legacy / operational deep-dives after initial ramp or when initial ramp fills
      const minStartWeek =
        topic.criticalityTier === "legacy_reference"
          ? initialRampWeeks + 1
          : user.workloadLevel === "crunch"
          ? Math.max(2, initialRampWeeks)
          : 1;
      targetWeek = minStartWeek;
      while (
        (weekBuckets.get(targetWeek) ?? 0) + totalMinutes >
          capacityForWeek(targetWeek) &&
        targetWeek < 24
      ) {
        targetWeek += 1;
      }
    }

    weekBuckets.set(targetWeek, (weekBuckets.get(targetWeek) ?? 0) + totalMinutes);

    const phase: PlannedSession["phase"] =
      targetWeek <= initialRampWeeks ? "initial_ramp" : "on_the_job";
    if (phase === "on_the_job") {
      deferredTopicsCount += 1;
    }

    let sessionType: PlannedSession["sessionType"] = "core";
    if (topic.criticalityTier === "production_critical") {
      sessionType = "quick_start";
    } else if (user.workloadLevel === "crunch" || totalMinutes <= 25) {
      sessionType = "micro_dive";
    } else if (topic.sampleExercise.trim().length > 20) {
      sessionType = "hands_on_lab";
    }

    let reason = "";
    if (topic.criticalityTier === "production_critical") {
      reason =
        phase === "initial_ramp"
          ? `Prioritized in Initial ${initialRampWeeks}-Week Ramp: prevents Sev-1 incidents & enables safe PRs.`
          : `Overflowed to Week ${targetWeek} due to tight initial hours; complete before on-call duties.`;
    } else if (topic.criticalityTier === "foundational") {
      reason = "Foundational mental model scheduled early to unlock dependent subsystems.";
    } else if (phase === "on_the_job") {
      reason = `Deferred to On-the-Job Week ${targetWeek} (${ongoingWeeklyHours}h/wk cadence) to keep initial ramp focused on critical systems.`;
    } else {
      reason = `Fits inside your ${initialRampWeeks}-week initial ramp budget (${initialWeeklyHours}h/wk).`;
    }

    sessions.push({
      id: `plan-${topic.id}`,
      topicId: topic.id,
      topicTitle: topic.title,
      subsystem: topic.subsystem,
      criticalityTier: topic.criticalityTier,
      phase,
      sessionType,
      plannedWeek: targetWeek,
      weekLabel:
        phase === "initial_ramp"
          ? `Week ${targetWeek} (Initial Ramp)`
          : `Week ${targetWeek} (On-the-Job)`,
      allocatedMinutes: totalMinutes,
      assessmentMinutes: assessMinutes,
      spacedReviewSchedule: getSpacedReviewLabel(topic.criticalityTier),
      reason,
      isLockedCritical: topic.criticalityTier === "production_critical",
      progressStatus: status,
      masteryScore: prog?.masteryScore ?? 0,
      prerequisitesMet,
      prerequisiteTitles: prereqTitles,
    });
  }

  // Group into weeks
  const maxWeek = Math.max(1, ...sessions.map((s) => s.plannedWeek));
  const weeks: AdaptivePlanSummary["weeks"] = [];
  for (let w = 1; w <= maxWeek; w++) {
    const wSessions = sessions.filter((s) => s.plannedWeek === w);
    if (wSessions.length === 0 && w > 1) continue;
    const weekPhase: "initial_ramp" | "on_the_job" =
      w <= initialRampWeeks ? "initial_ramp" : "on_the_job";
    const hasCritical = wSessions.some(
      (s) =>
        s.criticalityTier === "production_critical" ||
        s.criticalityTier === "foundational"
    );
    const theme =
      weekPhase === "initial_ramp"
        ? hasCritical
          ? "Initial Training: Production Safety & Foundations"
          : "Initial Training: Core Fluency & Labs"
        : "Deferred On-the-Job: Deep Dives & Legacy Context";

    weeks.push({
      weekNumber: w,
      label:
        weekPhase === "initial_ramp"
          ? `Week ${w} · Initial Ramp`
          : `Week ${w} · On-the-Job`,
      phase: weekPhase,
      theme,
      totalMinutes: wSessions.reduce((sum, s) => sum + s.allocatedMinutes, 0),
      capacityMinutes: capacityForWeek(w),
      sessions: wSessions,
    });
  }

  const prodCriticalTopics = activeTopics.filter(
    (t) =>
      t.criticalityTier === "production_critical" ||
      t.criticalityTier === "foundational"
  );
  const prodCriticalCompleted = prodCriticalTopics.filter((t) =>
    completedIds.has(t.id)
  ).length;

  let weightedEarned = 0;
  let weightedTotal = 0;
  for (const t of activeTopics) {
    const w =
      t.criticalityTier === "production_critical"
        ? 3
        : t.criticalityTier === "foundational"
        ? 2
        : 1;
    weightedTotal += w;
    const prog = progressMap.get(t.id);
    if (prog?.status === "completed") {
      weightedEarned += w;
    } else if (prog?.status === "in_progress") {
      weightedEarned += w * 0.45;
    } else if (prog?.status === "needs_reinforcement") {
      weightedEarned += w * 0.8;
    }
  }

  const readinessScore =
    weightedTotal > 0 ? Math.round((weightedEarned / weightedTotal) * 100) : 100;

  const pendingCriticalWeeks = sessions
    .filter(
      (s) =>
        s.criticalityTier === "production_critical" ||
        s.criticalityTier === "foundational"
    )
    .map((s) => s.plannedWeek);

  const estimatedWeeksToFirstPr =
    pendingCriticalWeeks.length > 0 ? Math.max(...pendingCriticalWeeks) : 1;

  return {
    weeklyHours: initialWeeklyHours,
    initialRampWeeks,
    initialWeeklyHours,
    ongoingWeeklyHours,
    workloadLevel: user.workloadLevel,
    effectiveWeeklyMinutes,
    effectiveOngoingMinutes,
    fullCorpusRawMinutes,
    fullPathEstimatedMinutes,
    readinessScore,
    productionCriticalTotal: prodCriticalTopics.length,
    productionCriticalCompleted: prodCriticalCompleted,
    deferredTopicsCount,
    estimatedWeeksToFirstPr,
    estimatedTotalWeeks: weeks.length,
    reinforcementDueCount,
    deduplicatedHoursSaved: Math.round((deduplicatedMinutesSaved / 60) * 10) / 10,
    sessions,
    weeks,
  };
}
