import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import { getDb, listDuplicateClusters, recordAudit } from "@/lib/db";
import type { DuplicateStatus } from "@/lib/types";

export async function PATCH(req: Request) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const clusterId = String(body.clusterId ?? "").trim();
    const status = String(body.status ?? "") as DuplicateStatus;

    const valid: DuplicateStatus[] = [
      "pending_review",
      "merged_canonical",
      "linked_supplement",
      "marked_legacy",
      "dismissed",
    ];
    if (!valid.includes(status)) {
      return NextResponse.json({ error: "Invalid duplicate resolution status." }, { status: 400 });
    }

    const db = getDb();
    const row = db
      .prepare("SELECT * FROM duplicate_clusters WHERE id = ?")
      .get(clusterId) as Record<string, unknown> | undefined;
    if (!row) {
      return NextResponse.json({ error: "Duplicate cluster not found." }, { status: 404 });
    }

    const primaryId = String(row.primary_material_id);
    const duplicateId = String(row.duplicate_material_id);
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE duplicate_clusters
      SET status = ?, resolved_by = ?, resolved_at = ?
      WHERE id = ?
    `).run(status, auth.user.id, now, clusterId);

    if (status === "merged_canonical") {
      db.prepare(`
        UPDATE materials
        SET duplicate_of_id = ?, is_canonical = 0, is_archived = 1, updated_at = ?
        WHERE id = ?
      `).run(primaryId, now, duplicateId);
    } else if (status === "marked_legacy") {
      db.prepare(`
        UPDATE materials
        SET duplicate_of_id = ?, is_canonical = 0, criticality_tier = 'legacy_reference', criticality_score = 30, updated_at = ?
        WHERE id = ?
      `).run(primaryId, now, duplicateId);
    } else if (status === "linked_supplement") {
      db.prepare(`
        UPDATE materials
        SET duplicate_of_id = NULL, is_canonical = 0, is_archived = 0, updated_at = ?
        WHERE id = ?
      `).run(now, duplicateId);
    } else if (status === "dismissed") {
      db.prepare(`
        UPDATE materials
        SET duplicate_of_id = NULL, is_canonical = 1, is_archived = 0, updated_at = ?
        WHERE id = ?
      `).run(now, duplicateId);
    }

    recordAudit(
      auth.user.id,
      auth.user.name,
      "RESOLVE_DUPLICATE",
      "duplicate_cluster",
      clusterId,
      `Set cluster "${String(row.cluster_title)}" to ${status}`
    );

    return NextResponse.json({ duplicates: listDuplicateClusters() });
  } catch {
    return NextResponse.json({ error: "Failed to resolve duplicate cluster." }, { status: 500 });
  }
}
