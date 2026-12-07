import { Router } from "express";
import multer from "multer";
import { db, UPLOAD_DIR } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { ingestUploadedFiles } from "../services/ingest.js";
import { chunkAndDedupeDocument, getDedupReport } from "../services/dedupe.js";
import { getAllConcepts, rebuildConceptsFromCanonicalChunks } from "../services/concepts.js";
import { getAllConflicts, resolveConflict, scanAndRecordConflicts } from "../services/conflicts.js";
import { summarizeTotalEstimate } from "../services/estimate.js";
import { saveUserPlan } from "../services/srs.js";

const upload = multer({ dest: UPLOAD_DIR });
const router = Router();

router.use(requireAuth, requireRole("trainer", "admin"));

router.post("/upload", upload.array("files", 20), async (req, res) => {
  try {
    const files = req.files || [];
    if (files.length === 0) {
      return res.status(400).json({ error: "Please attach at least one file" });
    }

    const ingested = await ingestUploadedFiles(files);
    const processedDocIds = [];
    for (const doc of ingested) {
      if (doc.status === "processed" && doc.text) {
        await chunkAndDedupeDocument(doc.id, doc.text);
        processedDocIds.push(doc.id);
      }
    }

    const concepts = await rebuildConceptsFromCanonicalChunks(processedDocIds);
    const conflicts = await scanAndRecordConflicts();

    // Refresh plans for existing learners so new material reflects in their roadmap
    const learners = db.prepare("SELECT id FROM users WHERE role = 'learner'").all();
    for (const l of learners) {
      saveUserPlan(l.id, "Curriculum updated with newly uploaded training materials");
    }

    return res.status(201).json({
      files: ingested,
      dedupReport: getDedupReport(),
      conceptsCount: concepts.length,
      conflictsCount: conflicts.filter((c) => c.status === "open").length,
    });
  } catch (err) {
    console.error("Upload pipeline error:", err);
    return res.status(500).json({ error: err.message || "Ingestion pipeline failed" });
  }
});

router.get("/dedup-report", (_req, res) => {
  return res.json(getDedupReport());
});

router.get("/concepts", (_req, res) => {
  const concepts = getAllConcepts();
  const estimate = summarizeTotalEstimate(concepts);
  return res.json({ concepts, estimate });
});

router.get("/insights", (_req, res) => {
  const failedConcepts = db
    .prepare(`
      SELECT
        c.id,
        c.name,
        c.category,
        COUNT(qa.id) AS attempts,
        ROUND(AVG(qa.score_pct), 1) AS avg_score,
        SUM(CASE WHEN qa.score_pct < 60 THEN 1 ELSE 0 END) AS fail_count
      FROM concepts c
      LEFT JOIN quiz_attempts qa ON qa.concept_id = c.id
      GROUP BY c.id
      ORDER BY fail_count DESC, avg_score ASC
    `)
    .all();

  const learners = db
    .prepare(`
      SELECT
        u.id, u.name, u.email,
        lp.initial_weeks, lp.hours_per_day, lp.on_job_hours_week,
        (SELECT coverage_pct FROM plans p WHERE p.user_id = u.id ORDER BY p.version DESC LIMIT 1) AS coverage_pct,
        (SELECT version FROM plans p WHERE p.user_id = u.id ORDER BY p.version DESC LIMIT 1) AS plan_version
      FROM users u
      LEFT JOIN learner_profiles lp ON lp.user_id = u.id
      WHERE u.role = 'learner'
    `)
    .all();

  return res.json({ failedConcepts, learners });
});

router.get("/conflicts", async (_req, res) => {
  const conflicts = await scanAndRecordConflicts();
  return res.json({
    conflicts,
    openCount: conflicts.filter((c) => c.status === "open").length,
    resolvedCount: conflicts.filter((c) => c.status === "resolved").length,
  });
});

router.post("/conflicts/:id/resolve", (req, res) => {
  const { canonical_truth } = req.body || {};
  const updated = resolveConflict(Number(req.params.id), canonical_truth);
  if (!updated) return res.status(404).json({ error: "Conflict not found" });
  return res.json({ conflict: updated, conflicts: getAllConflicts() });
});

export default router;
