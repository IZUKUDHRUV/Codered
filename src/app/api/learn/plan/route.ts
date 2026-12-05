import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api-auth";
import {
  getDb,
  getUserById,
  listMaterials,
  listProgressForUser,
  listTopics,
} from "@/lib/db";
import { generateAdaptiveLearningPlan } from "@/lib/planner";
import type { ExperienceLevel, WorkloadLevel } from "@/lib/types";

export async function GET() {
  const auth = await requireApiUser();
  if (auth.errorResponse) return auth.errorResponse;

  const topics = listTopics(false);
  const progress = listProgressForUser(auth.user.id);
  const materials = listMaterials(true);
  const plan = generateAdaptiveLearningPlan(auth.user, topics, progress, materials);

  return NextResponse.json({
    user: auth.user,
    plan,
    topics,
    progress,
    materialsSummary: {
      totalRaw: materials.length,
      canonicalCount: materials.filter((m) => m.isCanonical && !m.isArchived).length,
      archivedDuplicates: materials.filter((m) => m.isArchived).length,
    },
  });
}

export async function PATCH(req: Request) {
  const auth = await requireApiUser();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();

    const initialRampWeeks =
      body.initialRampWeeks !== undefined
        ? Math.max(1, Math.min(12, Math.round(Number(body.initialRampWeeks))))
        : auth.user.initialRampWeeks;

    const initialWeeklyHours =
      body.initialWeeklyHours !== undefined
        ? Math.max(1, Math.min(35, Number(body.initialWeeklyHours)))
        : body.weeklyHours !== undefined
        ? Math.max(1, Math.min(35, Number(body.weeklyHours)))
        : auth.user.initialWeeklyHours;

    const ongoingWeeklyHours =
      body.ongoingWeeklyHours !== undefined
        ? Math.max(1, Math.min(25, Number(body.ongoingWeeklyHours)))
        : auth.user.ongoingWeeklyHours;

    const validWorkloads: WorkloadLevel[] = ["light", "normal", "high", "crunch"];
    const workloadLevel: WorkloadLevel = validWorkloads.includes(body.workloadLevel)
      ? body.workloadLevel
      : auth.user.workloadLevel;

    const validExp: ExperienceLevel[] = ["novice", "intermediate", "transfer"];
    const experienceLevel: ExperienceLevel = validExp.includes(body.experienceLevel)
      ? body.experienceLevel
      : auth.user.experienceLevel;

    const track =
      typeof body.track === "string" && body.track.trim()
        ? body.track.trim()
        : auth.user.track;

    const db = getDb();
    db.prepare(`
      UPDATE users
      SET weekly_hours = ?, initial_ramp_weeks = ?, initial_weekly_hours = ?,
          ongoing_weekly_hours = ?, workload_level = ?, experience_level = ?, track = ?
      WHERE id = ?
    `).run(
      initialWeeklyHours,
      initialRampWeeks,
      initialWeeklyHours,
      ongoingWeeklyHours,
      workloadLevel,
      experienceLevel,
      track,
      auth.user.id
    );

    const updatedUser = getUserById(auth.user.id)!;
    const topics = listTopics(false);
    const progress = listProgressForUser(updatedUser.id);
    const materials = listMaterials(true);
    const plan = generateAdaptiveLearningPlan(updatedUser, topics, progress, materials);

    return NextResponse.json({
      user: updatedUser,
      plan,
    });
  } catch {
    return NextResponse.json({ error: "Failed to update learning preferences." }, { status: 400 });
  }
}
