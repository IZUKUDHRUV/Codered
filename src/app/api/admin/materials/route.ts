import crypto from "node:crypto";
import { NextResponse } from "next/server";
import {
  buildSummary,
  computeContentHash,
  computeMaterialSimilarity,
  detectDuplicatesForMaterial,
  extractKeyConcepts,
  generateQuizForText,
  inferSubsystem,
  scoreCriticality,
} from "@/lib/analyzer";
import { requireApiAdmin } from "@/lib/api-auth";
import {
  getDb,
  listDuplicateClusters,
  listMaterials,
  listTopics,
  recordAudit,
} from "@/lib/db";
import { detectMaterialType, extractMaterialContent } from "@/lib/extractor";
import type { CriticalityTier, MaterialType } from "@/lib/types";

export async function POST(req: Request) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const contentType = req.headers.get("content-type") ?? "";
    const uploadedPayloads: Array<{
      title: string;
      filename: string;
      buffer: Buffer;
      eraYear: number;
      subsystemHint: string;
      sourceAuthor: string;
      notes: string;
      overrideType?: MaterialType;
    }> = [];

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const eraYear = Number(form.get("eraYear") ?? new Date().getFullYear());
      const subsystemHint = String(form.get("subsystem") ?? "Auto-Detect");
      const sourceAuthor = String(form.get("sourceAuthor") ?? auth.user.name);
      const notes = String(form.get("notes") ?? "");
      const customTitle = String(form.get("title") ?? "").trim();

      const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
      if (files.length === 0) {
        return NextResponse.json({ error: "Please attach at least one file." }, { status: 400 });
      }
      for (const file of files) {
        const arrBuf = await file.arrayBuffer();
        const baseName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
        uploadedPayloads.push({
          title: files.length === 1 && customTitle ? customTitle : baseName,
          filename: file.name,
          buffer: Buffer.from(arrBuf),
          eraYear: Number.isNaN(eraYear) ? new Date().getFullYear() : eraYear,
          subsystemHint,
          sourceAuthor: sourceAuthor || auth.user.name,
          notes,
        });
      }
    } else {
      const body = await req.json();
      const title = String(body.title ?? "").trim();
      const filename = String(body.filename ?? "manual_note.md").trim();
      const text = String(body.content ?? "").trim();
      const eraYear = Number(body.eraYear ?? new Date().getFullYear());
      const subsystemHint = String(body.subsystem ?? "Auto-Detect");
      const sourceAuthor = String(body.sourceAuthor ?? auth.user.name);
      const overrideType = body.materialType as MaterialType | undefined;

      if (!title || !text) {
        return NextResponse.json(
          { error: "Title and content are required." },
          { status: 400 }
        );
      }

      uploadedPayloads.push({
        title,
        filename,
        buffer: Buffer.from(text, "utf8"),
        eraYear: Number.isNaN(eraYear) ? new Date().getFullYear() : eraYear,
        subsystemHint,
        sourceAuthor,
        notes: "",
        overrideType,
      });
    }

    const db = getDb();
    const createdMaterials = [];
    const detectedDuplicates = [];
    const proposedTopics = [];

    for (const item of uploadedPayloads) {
      const extracted = await extractMaterialContent(item.filename, item.buffer, item.notes);
      const materialType = item.overrideType ?? extracted.materialType;
      const formatExt = item.filename.split(".").pop()?.toLowerCase() ?? extracted.formatExt;
      const subsystem = inferSubsystem(
        `${item.title}\n${extracted.extractedText}`,
        item.subsystemHint
      );
      const { score, tier } = scoreCriticality(
        `${item.title}\n${extracted.extractedText}`,
        item.eraYear,
        subsystem
      );
      const keyConcepts = extractKeyConcepts(
        `${item.title} ${extracted.extractedText}`,
        7
      );
      const summary = buildSummary(item.title, extracted.extractedText, subsystem);
      const contentHash = computeContentHash(extracted.extractedText);
      const matId = `mat-${crypto.randomUUID().slice(0, 10)}`;
      const now = new Date().toISOString();

      const existingMaterials = listMaterials(true);
      const dupMatches = detectDuplicatesForMaterial(
        {
          id: matId,
          title: item.title,
          materialType,
          eraYear: item.eraYear,
          contentHash,
          extractedText: extracted.extractedText,
          keyConcepts,
          subsystem,
        },
        existingMaterials
      );

      const topDup = dupMatches[0];
      const isExactDup = topDup?.overlapType === "exact_duplicate";

      db.prepare(`
        INSERT INTO materials (
          id, title, filename, material_type, format_ext, subsystem, era_year, source_author,
          file_size_bytes, content_hash, extracted_text, summary, key_concepts_json,
          estimated_minutes, criticality_score, criticality_tier, duplicate_of_id,
          is_canonical, is_archived, analysis_status, uploaded_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'analyzed', ?, ?, ?)
      `).run(
        matId,
        item.title,
        item.filename,
        materialType,
        formatExt,
        subsystem,
        item.eraYear,
        item.sourceAuthor,
        item.buffer.byteLength,
        contentHash,
        extracted.extractedText,
        summary,
        JSON.stringify(keyConcepts),
        extracted.estimatedMinutes,
        score,
        tier,
        isExactDup ? topDup.existingMaterialId : null,
        isExactDup ? 0 : 1,
        0,
        auth.user.id,
        now,
        now
      );

      // Register duplicate clusters for admin review
      for (const match of dupMatches.slice(0, 2)) {
        const clusterId = `dup-${crypto.randomUUID().slice(0, 8)}`;
        db.prepare(`
          INSERT INTO duplicate_clusters (
            id, cluster_title, primary_material_id, duplicate_material_id,
            similarity_score, overlap_type, shared_concepts_json, ai_recommendation,
            status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', ?)
        `).run(
          clusterId,
          match.clusterTitle,
          match.existingMaterialId,
          matId,
          match.similarityScore,
          match.overlapType,
          JSON.stringify(match.sharedConcepts),
          match.aiRecommendation,
          now
        );
        detectedDuplicates.push(clusterId);
      }

      // Match to existing topic or propose a new AI-generated topic
      const existingTopics = listTopics(true);
      let bestTopic: { id: string; score: number } | null = null;
      for (const t of existingTopics) {
        const sim = computeMaterialSimilarity(
          extracted.extractedText,
          keyConcepts,
          `${t.title} ${t.description} ${t.keyTakeaways.join(" ")}`,
          t.keyTakeaways
        );
        if (
          (t.subsystem === subsystem && sim.similarity >= 0.28) ||
          sim.similarity >= 0.45
        ) {
          if (!bestTopic || sim.similarity > bestTopic.score) {
            bestTopic = { id: t.id, score: sim.similarity };
          }
        }
      }

      if (bestTopic) {
        db.prepare(`
          INSERT OR REPLACE INTO material_topics (material_id, topic_id, relevance_score, coverage_role)
          VALUES (?, ?, ?, ?)
        `).run(
          matId,
          bestTopic.id,
          Math.max(0.65, bestTopic.score),
          isExactDup ? "legacy_overlap" : "supplement"
        );
      } else {
        const topicId = `top-${crypto.randomUUID().slice(0, 8)}`;
        const slug = `${item.title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "")
          .slice(0, 42)}-${topicId.slice(-4)}`;
        const prodImpact =
          tier === "production_critical"
            ? `Protects ${subsystem} production invariants and reduces incident recovery risk.`
            : `Builds practical fluency across ${subsystem} workflows (${keyConcepts.slice(0, 3).join(", ")}).`;
        const quizzes = generateQuizForText(item.title, subsystem, keyConcepts, prodImpact);
        const takeaways = [
          summary,
          `Core concepts: ${keyConcepts.slice(0, 4).join(", ") || subsystem}.`,
          `Source artifact: ${item.filename} (${item.eraYear}).`,
        ];

        const inferredPrereq =
          existingTopics.find(
            (t) =>
              t.subsystem === subsystem &&
              t.criticalityTier === "foundational" &&
              t.status === "approved"
          ) ??
          existingTopics.find(
            (t) => t.criticalityTier === "foundational" && t.status === "approved"
          );
        const prereqIds = inferredPrereq ? [inferredPrereq.id] : [];

        db.prepare(`
          INSERT INTO topics (
            id, slug, title, subsystem, description, criticality_tier, criticality_score,
            reinforcement_priority, estimated_minutes, prerequisite_ids_json, status, order_index,
            key_takeaways_json, production_impact, sample_exercise, quiz_questions_json, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ai_proposed', ?, ?, ?, ?, ?, ?, ?)
        `).run(
          topicId,
          slug,
          item.title,
          subsystem,
          summary,
          tier,
          score,
          tier === "production_critical" ? 9 : 6,
          extracted.estimatedMinutes,
          JSON.stringify(prereqIds),
          existingTopics.length + 1,
          JSON.stringify(takeaways),
          prodImpact,
          `Review ${item.filename} and validate ${keyConcepts[0] ?? subsystem} against a local test fixture.`,
          JSON.stringify(quizzes),
          now,
          now
        );

        db.prepare(`
          INSERT INTO material_topics (material_id, topic_id, relevance_score, coverage_role)
          VALUES (?, ?, 0.95, 'primary')
        `).run(matId, topicId);

        proposedTopics.push(topicId);
      }

      createdMaterials.push(matId);
      recordAudit(
        auth.user.id,
        auth.user.name,
        "UPLOAD_AND_ANALYZE",
        "material",
        matId,
        `Ingested ${item.filename} (${materialType.toUpperCase()}, ${subsystem}, ${tier}) — ${dupMatches.length} overlap(s) detected`
      );
    }

    return NextResponse.json(
      {
        createdCount: createdMaterials.length,
        detectedDuplicatesCount: detectedDuplicates.length,
        proposedTopicsCount: proposedTopics.length,
        materials: listMaterials(true),
        duplicates: listDuplicateClusters(),
        topics: listTopics(true),
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Material upload error:", err);
    return NextResponse.json({ error: "Failed to ingest and analyze material." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const materialId = String(body.materialId ?? "").trim();
    const db = getDb();
    const existing = db
      .prepare("SELECT * FROM materials WHERE id = ?")
      .get(materialId) as Record<string, unknown> | undefined;
    if (!existing) {
      return NextResponse.json({ error: "Material not found." }, { status: 404 });
    }

    const title = typeof body.title === "string" && body.title.trim() ? body.title.trim() : String(existing.title);
    const subsystem = typeof body.subsystem === "string" && body.subsystem.trim() ? body.subsystem.trim() : String(existing.subsystem);
    const criticalityTier = (body.criticalityTier as CriticalityTier) ?? (existing.criticality_tier as CriticalityTier);
    const isArchived = body.isArchived !== undefined ? (body.isArchived ? 1 : 0) : Number(existing.is_archived);
    const isCanonical = body.isCanonical !== undefined ? (body.isCanonical ? 1 : 0) : Number(existing.is_canonical);
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE materials
      SET title = ?, subsystem = ?, criticality_tier = ?, is_archived = ?, is_canonical = ?, updated_at = ?
      WHERE id = ?
    `).run(title, subsystem, criticalityTier, isArchived, isCanonical, now, materialId);

    // Also allow linking material to a specific topic
    if (typeof body.assignTopicId === "string" && body.assignTopicId.trim()) {
      db.prepare(`
        INSERT OR REPLACE INTO material_topics (material_id, topic_id, relevance_score, coverage_role)
        VALUES (?, ?, 0.9, 'supplement')
      `).run(materialId, body.assignTopicId.trim());
    }

    recordAudit(
      auth.user.id,
      auth.user.name,
      "UPDATE_MATERIAL",
      "material",
      materialId,
      `Updated "${title}" (subsystem=${subsystem}, tier=${criticalityTier}, archived=${Boolean(isArchived)})`
    );

    return NextResponse.json({ materials: listMaterials(true) });
  } catch {
    return NextResponse.json({ error: "Failed to update material." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const materialId = searchParams.get("id")?.trim();
    if (!materialId) {
      return NextResponse.json({ error: "Missing material id." }, { status: 400 });
    }
    const db = getDb();
    const row = db.prepare("SELECT title FROM materials WHERE id = ?").get(materialId) as
      | { title: string }
      | undefined;
    if (!row) {
      return NextResponse.json({ error: "Material not found." }, { status: 404 });
    }
    db.prepare("DELETE FROM materials WHERE id = ?").run(materialId);
    recordAudit(auth.user.id, auth.user.name, "DELETE_MATERIAL", "material", materialId, `Deleted "${row.title}"`);
    return NextResponse.json({ materials: listMaterials(true) });
  } catch {
    return NextResponse.json({ error: "Failed to delete material." }, { status: 500 });
  }
}
