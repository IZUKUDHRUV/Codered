import { Router } from "express";
import bcrypt from "bcryptjs";
import { db } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { getAllConcepts } from "../services/concepts.js";
import { getDedupReport } from "../services/dedupe.js";
import { estimateConceptHours } from "../services/estimate.js";
import { saveUserPlan } from "../services/srs.js";

const router = Router();
router.use(requireAuth, requireRole("admin"));

router.get("/overview", (_req, res) => {
  const users = db
    .prepare(`
      SELECT
        u.id, u.username, u.name, u.email, u.role, u.created_at,
        lp.initial_weeks, lp.hours_per_day, lp.on_job_hours_week,
        (SELECT coverage_pct FROM plans p WHERE p.user_id = u.id ORDER BY p.version DESC LIMIT 1) AS coverage_pct,
        (SELECT version FROM plans p WHERE p.user_id = u.id ORDER BY p.version DESC LIMIT 1) AS plan_version
      FROM users u
      LEFT JOIN learner_profiles lp ON lp.user_id = u.id
      ORDER BY u.id DESC
    `)
    .all();

  const dedupReport = getDedupReport();
  const concepts = getAllConcepts();
  const failedConcepts = db
    .prepare(`
      SELECT
        c.id, c.name, c.category,
        COUNT(qa.id) AS attempts,
        ROUND(AVG(qa.score_pct), 1) AS avg_score,
        SUM(CASE WHEN qa.score_pct < 60 THEN 1 ELSE 0 END) AS fail_count
      FROM concepts c
      LEFT JOIN quiz_attempts qa ON qa.concept_id = c.id
      GROUP BY c.id
      ORDER BY fail_count DESC, avg_score ASC
    `)
    .all();

  return res.json({ users, dedupReport, concepts, failedConcepts });
});

router.post("/users", (req, res) => {
  const { name, username, email, password, role = "learner" } = req.body || {};
  if (!name || !email || !password || String(password).length < 6) {
    return res
      .status(400)
      .json({ error: "Name, email, and password (min 6 chars) are required" });
  }
  const cleanRole = ["trainer", "learner", "admin"].includes(role) ? role : "learner";
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanUsername = String(username || cleanEmail.split("@")[0]).trim();

  const existing = db
    .prepare("SELECT id FROM users WHERE lower(email) = ? OR lower(username) = lower(?)")
    .get(cleanEmail, cleanUsername);
  if (existing) {
    return res.status(409).json({ error: "Username or email already exists" });
  }

  const hash = bcrypt.hashSync(String(password), 10);
  const info = db
    .prepare("INSERT INTO users (username, name, email, password_hash, role) VALUES (?, ?, ?, ?, ?)")
    .run(cleanUsername, String(name).trim(), cleanEmail, hash, cleanRole);

  if (cleanRole === "learner") {
    db.prepare(
      "INSERT INTO learner_profiles (user_id, initial_weeks, hours_per_day, on_job_hours_week) VALUES (?, 3, 6, 3)"
    ).run(info.lastInsertRowid);
    saveUserPlan(info.lastInsertRowid, "Initial plan provisioned by Admin");
  }

  return res.status(201).json({
    user: {
      id: info.lastInsertRowid,
      username: cleanUsername,
      name: String(name).trim(),
      email: cleanEmail,
      role: cleanRole,
    },
  });
});

router.patch("/users/:id", (req, res) => {
  const userId = Number(req.params.id);
  const { role, password } = req.body || {};
  const existing = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!existing) return res.status(404).json({ error: "User not found" });

  if (userId === req.user.id && role && role !== "admin") {
    return res.status(400).json({ error: "Cannot demote your own active admin account" });
  }

  const nextRole = ["trainer", "learner", "admin"].includes(role) ? role : existing.role;
  db.prepare("UPDATE users SET role = ? WHERE id = ?").run(nextRole, userId);

  if (password && String(password).length >= 6) {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
      bcrypt.hashSync(String(password), 10),
      userId
    );
  }
  if (nextRole === "learner") {
    const prof = db.prepare("SELECT user_id FROM learner_profiles WHERE user_id = ?").get(userId);
    if (!prof) {
      db.prepare(
        "INSERT INTO learner_profiles (user_id, initial_weeks, hours_per_day, on_job_hours_week) VALUES (?, 3, 6, 3)"
      ).run(userId);
      saveUserPlan(userId, "Initialized learner profile");
    }
  }
  return res.json({ ok: true });
});

router.delete("/users/:id", (req, res) => {
  const userId = Number(req.params.id);
  if (userId === req.user.id) {
    return res.status(400).json({ error: "Cannot delete your own active admin account" });
  }
  db.prepare("DELETE FROM users WHERE id = ?").run(userId);
  return res.json({ ok: true });
});

router.delete("/documents/:id", (req, res) => {
  const docId = Number(req.params.id);
  db.prepare("DELETE FROM documents WHERE id = ?").run(docId);
  return res.json({ ok: true });
});

router.patch("/concepts/:id", (req, res) => {
  const conceptId = req.params.id;
  const existing = db.prepare("SELECT * FROM concepts WHERE id = ?").get(conceptId);
  if (!existing) return res.status(404).json({ error: "Concept not found" });

  const { name, summary, category, difficulty } = req.body || {};
  const nextCat = ["foundational", "production_critical", "advanced", "optional"].includes(category)
    ? category
    : existing.category;
  const nextDiff = [1.0, 1.3, 1.6].includes(Number(difficulty))
    ? Number(difficulty)
    : existing.difficulty;

  const exCount =
    db.prepare("SELECT COUNT(*) as cnt FROM exercises WHERE concept_id = ?").get(conceptId)?.cnt || 1;
  const est = estimateConceptHours({
    wordCount: 250,
    difficulty: nextDiff,
    exerciseCount: exCount,
    videoMinutes: 0,
  });

  db.prepare(`
    UPDATE concepts
    SET name = ?, summary = ?, category = ?, difficulty = ?, estimated_hours = ?, formula_breakdown = ?
    WHERE id = ?
  `).run(
    name ? String(name).trim() : existing.name,
    summary ? String(summary).trim() : existing.summary,
    nextCat,
    nextDiff,
    Math.max(est.hours, existing.estimated_hours),
    est.formula,
    conceptId
  );

  const learners = db.prepare("SELECT id FROM users WHERE role = 'learner'").all();
  for (const l of learners) {
    saveUserPlan(l.id, `Admin updated "${name || existing.name}" (${nextCat})`);
  }
  return res.json({ ok: true });
});

export default router;
