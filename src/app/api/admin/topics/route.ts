import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { generateQuizForText } from "@/lib/analyzer";
import { requireApiAdmin } from "@/lib/api-auth";
import { getDb, listLearningPaths, listTopics, recordAudit } from "@/lib/db";
import type { CriticalityTier, TopicStatus } from "@/lib/types";

export async function PATCH(req: Request) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const topicId = String(body.topicId ?? "").trim();
    const db = getDb();
    const existing = db.prepare("SELECT * FROM topics WHERE id = ?").get(topicId) as
      | Record<string, unknown>
      | undefined;
    if (!existing) {
      return NextResponse.json({ error: "Topic not found." }, { status: 404 });
    }

    const title = typeof body.title === "string" && body.title.trim() ? body.title.trim() : String(existing.title);
    const subsystem = typeof body.subsystem === "string" && body.subsystem.trim() ? body.subsystem.trim() : String(existing.subsystem);
    const description = typeof body.description === "string" ? body.description.trim() : String(existing.description);
    const productionImpact = typeof body.productionImpact === "string" ? body.productionImpact.trim() : String(existing.production_impact);
    const status = (body.status as TopicStatus) ?? (existing.status as TopicStatus);
    const criticalityTier = (body.criticalityTier as CriticalityTier) ?? (existing.criticality_tier as CriticalityTier);
    const estimatedMinutes =
      body.estimatedMinutes !== undefined
        ? Math.max(5, Math.min(180, Number(body.estimatedMinutes)))
        : Number(existing.estimated_minutes);
    const reinforcementPriority =
      body.reinforcementPriority !== undefined
        ? Math.max(1, Math.min(10, Number(body.reinforcementPriority)))
        : Number(existing.reinforcement_priority);
    const orderIndex =
      body.orderIndex !== undefined ? Number(body.orderIndex) : Number(existing.order_index);
    const prerequisiteIds = Array.isArray(body.prerequisiteIds)
      ? JSON.stringify(body.prerequisiteIds)
      : String(existing.prerequisite_ids_json);

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE topics
      SET title = ?, subsystem = ?, description = ?, production_impact = ?, status = ?,
          criticality_tier = ?, estimated_minutes = ?, reinforcement_priority = ?,
          order_index = ?, prerequisite_ids_json = ?, updated_at = ?
      WHERE id = ?
    `).run(
      title,
      subsystem,
      description,
      productionImpact,
      status,
      criticalityTier,
      estimatedMinutes,
      reinforcementPriority,
      orderIndex,
      prerequisiteIds,
      now,
      topicId
    );

    // Ensure approved topics are attached to default path if not yet present
    if (status === "approved") {
      const pathRow = db
        .prepare("SELECT id FROM learning_paths WHERE is_default = 1 LIMIT 1")
        .get() as { id: string } | undefined;
      if (pathRow) {
        const existsInPath = db
          .prepare("SELECT id FROM learning_path_items WHERE path_id = ? AND topic_id = ?")
          .get(pathRow.id, topicId);
        if (!existsInPath) {
          db.prepare(`
            INSERT INTO learning_path_items (id, path_id, topic_id, order_index, is_mandatory, reinforcement_interval_days)
            VALUES (?, ?, ?, ?, ?, ?)
          `).run(
            `lpi-${crypto.randomUUID().slice(0, 8)}`,
            pathRow.id,
            topicId,
            orderIndex,
            criticalityTier === "legacy_reference" ? 0 : 1,
            criticalityTier === "production_critical" ? 5 : 10
          );
        }
      }
    }

    recordAudit(
      auth.user.id,
      auth.user.name,
      "REVIEW_TOPIC",
      "topic",
      topicId,
      `Reviewed "${title}" -> status=${status}, tier=${criticalityTier}`
    );

    return NextResponse.json({
      topics: listTopics(true),
      learningPaths: listLearningPaths(),
    });
  } catch {
    return NextResponse.json({ error: "Failed to update topic." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const title = String(body.title ?? "").trim();
    const subsystem = String(body.subsystem ?? "Core Platform").trim();
    const description = String(body.description ?? "").trim();
    const criticalityTier = (body.criticalityTier as CriticalityTier) ?? "foundational";
    const estimatedMinutes = Math.max(10, Math.min(180, Number(body.estimatedMinutes ?? 25)));
    const productionImpact = String(
      body.productionImpact ?? "Reduces onboarding ramp time and enforces safe system usage."
    ).trim();

    if (!title || !description) {
      return NextResponse.json({ error: "Title and description are required." }, { status: 400 });
    }

    const db = getDb();
    const existingTopics = listTopics(true);
    const id = `top-${crypto.randomUUID().slice(0, 8)}`;
    const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}-${id.slice(-4)}`;
    const now = new Date().toISOString();
    const quizzes = generateQuizForText(title, subsystem, [subsystem, title], productionImpact);

    db.prepare(`
      INSERT INTO topics (
        id, slug, title, subsystem, description, criticality_tier, criticality_score,
        reinforcement_priority, estimated_minutes, prerequisite_ids_json, status, order_index,
        key_takeaways_json, production_impact, sample_exercise, quiz_questions_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 'approved', ?, ?, ?, '', ?, ?, ?)
    `).run(
      id,
      slug,
      title,
      subsystem,
      description,
      criticalityTier,
      criticalityTier === "production_critical" ? 95 : 75,
      criticalityTier === "production_critical" ? 9 : 6,
      estimatedMinutes,
      existingTopics.length + 1,
      JSON.stringify([description, productionImpact]),
      productionImpact,
      JSON.stringify(quizzes),
      now,
      now
    );

    recordAudit(auth.user.id, auth.user.name, "CREATE_TOPIC", "topic", id, `Created topic "${title}"`);
    return NextResponse.json({ topics: listTopics(true) }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create topic." }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const pathId = String(body.pathId ?? "").trim();
    const items = Array.isArray(body.items) ? body.items : [];
    const db = getDb();

    const pathExists = db.prepare("SELECT id, title FROM learning_paths WHERE id = ?").get(pathId) as
      | { id: string; title: string }
      | undefined;
    if (!pathExists) {
      return NextResponse.json({ error: "Learning path not found." }, { status: 404 });
    }

    db.prepare("DELETE FROM learning_path_items WHERE path_id = ?").run(pathId);
    const ins = db.prepare(`
      INSERT INTO learning_path_items (id, path_id, topic_id, order_index, is_mandatory, reinforcement_interval_days)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    items.forEach(
      (
        item: { topicId: string; isMandatory?: boolean; reinforcementIntervalDays?: number },
        idx: number
      ) => {
        ins.run(
          `lpi-${crypto.randomUUID().slice(0, 8)}`,
          pathId,
          String(item.topicId),
          idx + 1,
          item.isMandatory === false ? 0 : 1,
          Math.max(1, Number(item.reinforcementIntervalDays ?? 7))
        );
      }
    );

    recordAudit(
      auth.user.id,
      auth.user.name,
      "UPDATE_LEARNING_PATH",
      "learning_path",
      pathId,
      `Reordered ${items.length} topics in "${pathExists.title}"`
    );

    return NextResponse.json({ learningPaths: listLearningPaths() });
  } catch {
    return NextResponse.json({ error: "Failed to update learning path." }, { status: 500 });
  }
}
