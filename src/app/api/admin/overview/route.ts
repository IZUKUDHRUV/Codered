import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import {
  listAllProgress,
  listAllUsers,
  listAuditLogs,
  listDuplicateClusters,
  listLearningPaths,
  listMaterials,
  listTopics,
} from "@/lib/db";
import { generateAdaptiveLearningPlan } from "@/lib/planner";

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  const users = listAllUsers();
  const materials = listMaterials(true);
  const topics = listTopics(true);
  const duplicates = listDuplicateClusters();
  const learningPaths = listLearningPaths();
  const allProgress = listAllProgress();
  const auditLogs = listAuditLogs(25);

  const approvedTopics = topics.filter((t) => t.status === "approved");

  const learnerSummaries = users
    .filter((u) => u.role === "engineer")
    .map((u) => {
      const userProg = allProgress.filter((p) => p.userId === u.id);
      const plan = generateAdaptiveLearningPlan(u, approvedTopics, userProg, materials);
      const totalMinutesSpent = userProg.reduce((s, p) => s + p.timeSpentMinutes, 0);
      const avgMastery =
        userProg.length > 0
          ? Math.round(
              userProg.reduce((s, p) => s + p.masteryScore, 0) / userProg.length
            )
          : 0;
      const completedCount = userProg.filter((p) => p.status === "completed").length;
      return {
        user: u,
        readinessScore: plan.readinessScore,
        productionCriticalCompleted: plan.productionCriticalCompleted,
        productionCriticalTotal: plan.productionCriticalTotal,
        completedCount,
        totalTopics: approvedTopics.length,
        totalMinutesSpent,
        avgMastery,
        reinforcementDueCount: plan.reinforcementDueCount,
        estimatedWeeksToFirstPr: plan.estimatedWeeksToFirstPr,
      };
    });

  return NextResponse.json({
    users,
    materials,
    topics,
    duplicates,
    learningPaths,
    learnerSummaries,
    auditLogs,
  });
}
