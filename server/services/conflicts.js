import { db } from "../db.js";
import { detectConflictsWithAi } from "./ai.js";
import { getAllConcepts } from "./concepts.js";

export async function scanAndRecordConflicts() {
  const docs = db
    .prepare(`
      SELECT d.id, d.filename, GROUP_CONCAT(c.content, ' ') AS content
      FROM documents d
      JOIN chunks c ON c.document_id = d.id
      WHERE d.status = 'processed'
      GROUP BY d.id
    `)
    .all();

  if (docs.length < 2) return getAllConflicts();

  const concepts = getAllConcepts();
  const detected = await detectConflictsWithAi(docs, concepts);

  const existingKeys = new Set(
    db
      .prepare("SELECT doc_a_name, doc_b_name, conflict_type FROM conflicts")
      .all()
      .map((r) => `${r.doc_a_name}|${r.doc_b_name}|${r.conflict_type}`)
  );

  const ins = db.prepare(`
    INSERT INTO conflicts (concept_id, doc_a_name, doc_b_name, claim_a, claim_b, conflict_type, severity, canonical_truth, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open')
  `);

  for (const c of detected) {
    const key = `${c.doc_a_name}|${c.doc_b_name}|${c.conflict_type}`;
    if (existingKeys.has(key)) continue;
    existingKeys.add(key);
    ins.run(
      c.concept_id || null,
      String(c.doc_a_name || "Unknown"),
      String(c.doc_b_name || "Unknown"),
      String(c.claim_a || ""),
      String(c.claim_b || ""),
      String(c.conflict_type || "protocol_drift"),
      c.severity === "high" ? "high" : "medium",
      String(c.suggested_truth || "")
    );
  }

  return getAllConflicts();
}

export function getAllConflicts() {
  return db
    .prepare(`
      SELECT cf.*, co.name AS concept_name
      FROM conflicts cf
      LEFT JOIN concepts co ON co.id = cf.concept_id
      ORDER BY CASE WHEN cf.status = 'open' THEN 0 ELSE 1 END,
               CASE WHEN cf.severity = 'high' THEN 0 ELSE 1 END,
               cf.id DESC
    `)
    .all();
}

export function resolveConflict(id, canonicalTruth) {
  const existing = db.prepare("SELECT * FROM conflicts WHERE id = ?").get(id);
  if (!existing) return null;
  const truth = String(canonicalTruth || existing.canonical_truth || "").trim();
  db.prepare(`
    UPDATE conflicts SET canonical_truth = ?, status = 'resolved' WHERE id = ?
  `).run(truth, id);
  return db.prepare("SELECT * FROM conflicts WHERE id = ?").get(id);
}

export function getResolvedWarningsMap() {
  const rows = db
    .prepare("SELECT * FROM conflicts WHERE status = 'resolved' AND concept_id IS NOT NULL")
    .all();
  const map = {};
  for (const r of rows) {
    if (!map[r.concept_id]) map[r.concept_id] = [];
    map[r.concept_id].push({
      id: r.id,
      doc_a_name: r.doc_a_name,
      doc_b_name: r.doc_b_name,
      canonical_truth: r.canonical_truth,
      severity: r.severity,
    });
  }
  return map;
}
