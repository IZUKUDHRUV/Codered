import { Router } from "express";
import { db } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { generateFiveMcq } from "../services/ai.js";
import { getAllConcepts } from "../services/concepts.js";
import { summarizeTotalEstimate } from "../services/estimate.js";
import { getLatestPlan, recordQuizAndAdapt, saveUserPlan } from "../services/srs.js";

const router = Router();
router.use(requireAuth, requireRole("learner"));

router.get("/setup", (req, res) => {
  const profile =
    db.prepare("SELECT * FROM learner_profiles WHERE user_id = ?").get(req.user.id) || {
      initial_weeks: 3,
      hours_per_day: 6,
      on_job_hours_week: 3,
      target_date: null,
    };
  const concepts = getAllConcepts();
  const estimate = summarizeTotalEstimate(concepts);
  const latest = getLatestPlan(req.user.id);
  return res.json({ profile, estimate, latest });
});

router.post("/setup", (req, res) => {
  const {
    initial_weeks = 3,
    hours_per_day = 6,
    on_job_hours_week = 3,
    target_date = null,
  } = req.body || {};

  const w = Math.max(1, Math.min(12, Number(initial_weeks)));
  const hDay = Math.max(0.5, Math.min(12, Number(hours_per_day)));
  const hJob = Math.max(1, Math.min(25, Number(on_job_hours_week)));
  const cleanDate = target_date ? String(target_date).slice(0, 10) : null;

  db.prepare(`
    INSERT INTO learner_profiles (user_id, initial_weeks, hours_per_day, on_job_hours_week, target_date)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      initial_weeks = excluded.initial_weeks,
      hours_per_day = excluded.hours_per_day,
      on_job_hours_week = excluded.on_job_hours_week,
      target_date = excluded.target_date
  `).run(req.user.id, w, hDay, hJob, cleanDate);

  const summary = `Updated constraints: ${w} wk (${hDay}h/day) initial → ${hJob}h/wk on-the-job${cleanDate ? ` (target ${cleanDate})` : ""}.`;
  const saved = saveUserPlan(req.user.id, summary);
  return res.json(saved);
});

router.get("/plan", (req, res) => {
  const latest = getLatestPlan(req.user.id);
  const today = new Date().toISOString().slice(0, 10);
  const reviewsDue = db
    .prepare(`
      SELECT r.*, c.name, c.category
      FROM reviews r
      JOIN concepts c ON c.id = r.concept_id
      WHERE r.user_id = ?
      ORDER BY r.due_date ASC
    `)
    .all(req.user.id);
  const history = db
    .prepare("SELECT version, change_summary, coverage_pct, created_at FROM plans WHERE user_id = ? ORDER BY version DESC LIMIT 5")
    .all(req.user.id);

  return res.json({
    ...latest,
    reviews: reviewsDue,
    dueTodayCount: reviewsDue.filter((r) => r.due_date <= today).length,
    history,
  });
});

router.get("/quiz/:conceptId", async (req, res) => {
  const concept = getAllConcepts().find((c) => c.id === req.params.conceptId);
  if (!concept) return res.status(404).json({ error: "Concept not found" });

  const chunks = db
    .prepare("SELECT content FROM chunks WHERE id IN (SELECT value FROM json_each(?))")
    .all(JSON.stringify(concept.source_chunk_ids))
    .map((r) => r.content)
    .join("\n");

  const questions = await generateFiveMcq(concept, chunks);
  return res.json({ concept, questions });
});

router.post("/quiz/:conceptId", (req, res) => {
  const concept = db.prepare("SELECT id FROM concepts WHERE id = ?").get(req.params.conceptId);
  if (!concept) return res.status(404).json({ error: "Concept not found" });

  const { answers = [], questions = [] } = req.body || {};
  const total = Math.max(1, questions.length || 5);
  let correct = 0;
  for (let i = 0; i < total; i++) {
    if (questions[i] && Number(answers[i]) === Number(questions[i].correctIndex)) {
      correct += 1;
    }
  }
  const scorePct = Math.round((correct / total) * 100);
  const adapted = recordQuizAndAdapt(req.user.id, req.params.conceptId, scorePct, answers);
  return res.json({ correct, total, ...adapted });
});

router.get("/reviews", (req, res) => {
  const reviews = db
    .prepare(`
      SELECT r.*, c.name, c.summary, c.category
      FROM reviews r
      JOIN concepts c ON c.id = r.concept_id
      WHERE r.user_id = ?
      ORDER BY r.due_date ASC
    `)
    .all(req.user.id);
  return res.json({ reviews });
});

export default router;
