import { Router } from "express";
import { db } from "../db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { generateFiveMcq, gradeIncidentDiagnosis } from "../services/ai.js";
import { getAllConcepts } from "../services/concepts.js";
import { getResolvedWarningsMap } from "../services/conflicts.js";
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
    legacyWarnings: getResolvedWarningsMap(),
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

function buildIncidentScenarios(concepts) {
  const pick = (slug, fallbackIdx = 0) =>
    concepts.find((c) => c.id.includes(slug)) || concepts[fallbackIdx] || concepts[0];

  const idem = pick("idempotency", 0);
  const webhook = pick("webhook", 1);
  const pci = pick("pci", 2);

  return [
    {
      id: "inc-double-charge",
      title: "Sev-1: Mobile Retries Triggered 42 Duplicate Card Charges",
      severity: "SEV-1",
      concept_id: idem?.id || "idempotency-keys",
      concept_name: idem?.name || "Idempotency Keys & Double-Charge Prevention",
      alertLog:
        "14:03 UTC | gateway-ingress | WARN: 42 duplicate settlements detected on POST /charges within 90s during carrier 504 retry burst. OneNote legacy draft suggested skipping Redis lock under high load.",
      prompt:
        "Explain the root cause invariant that failed and choose the safest immediate production mitigation.",
      options: [
        "Enforce mandatory UUID Idempotency-Key + SHA-256 request digest inside the ACID transaction and reject missing keys.",
        "Follow the legacy OneNote tip and disable Redis idempotency locks during traffic spikes.",
        "Switch POST /charges traffic to the 2009 SOAP XML clearing endpoint.",
        "Increase client retry timeout from 5s to 120s without changing server state.",
      ],
      correctActionIndex: 0,
      expectedKeywords: ["idempotency", "key", "duplicate"],
    },
    {
      id: "inc-webhook-replay",
      title: "Sev-2: Stale Acquirer Webhook Replayed Out-of-Order",
      severity: "SEV-2",
      concept_id: webhook?.id || "webhook-hmac",
      concept_name: webhook?.name || "Webhook HMAC Verification & Replay Defense",
      alertLog:
        "09:18 UTC | settlement-worker | ALERT: Captured webhook with X-Signature accepted 14 minutes after original timestamp, flipping a refunded invoice back to CAPTURED.",
      prompt:
        "Identify why the stale webhook bypassed defense and select the canonical fix.",
      options: [
        "Validate HMAC-SHA256 in constant time AND reject timestamps older than 300 seconds.",
        "Accept all webhooks regardless of timestamp so delayed callbacks never fail.",
        "Store raw PANs inside webhook logs for manual auditing.",
        "Disable X-Signature checking behind the internal load balancer.",
      ],
      correctActionIndex: 0,
      expectedKeywords: ["300", "timestamp", "hmac"],
    },
    {
      id: "inc-pci-log",
      title: "Security Alert: Unmasked Card Data Found in Telemetry Stream",
      severity: "SEV-1",
      concept_id: pci?.id || "pci-tokenization",
      concept_name: pci?.name || "PCI-DSS Tokenization & Log Redaction",
      alertLog:
        "22:41 UTC | log-router | CRITICAL: Raw 16-digit PAN strings detected in structured debug logs emitted by a new staging collector.",
      prompt:
        "Explain the PCI enclave boundary breach and pick the canonical remediation.",
      options: [
        "Tokenize card data into opaque tok_live_* tokens at the edge CDE enclave and enforce log redaction before ingress.",
        "Encrypt logs on the client browser with Base64 before sending PANs to primary SQL.",
        "Keep raw PANs in debug logs for 24 hours only.",
        "Move telemetry into a 2009 SOAP XML batch file.",
      ],
      correctActionIndex: 0,
      expectedKeywords: ["token", "cde", "pan"],
    },
  ];
}

router.get("/incident", (req, res) => {
  const concepts = getAllConcepts();
  const scenarios = buildIncidentScenarios(concepts);
  const attempts = db
    .prepare("SELECT * FROM incident_attempts WHERE user_id = ? ORDER BY id DESC LIMIT 10")
    .all(req.user.id);
  const avgReadiness =
    attempts.length > 0
      ? Math.round(attempts.reduce((s, a) => s + a.score_pct, 0) / attempts.length)
      : null;

  return res.json({
    scenarios,
    attempts,
    avgReadiness,
    legacyWarnings: getResolvedWarningsMap(),
  });
});

router.post("/incident", async (req, res) => {
  const { scenario_id, diagnosis = "", selected_option_index = -1 } = req.body || {};
  const concepts = getAllConcepts();
  const scenario = buildIncidentScenarios(concepts).find((s) => s.id === scenario_id);
  if (!scenario) return res.status(404).json({ error: "Scenario not found" });

  const result = await gradeIncidentDiagnosis(scenario, diagnosis, selected_option_index);
  db.prepare(`
    INSERT INTO incident_attempts (user_id, scenario_id, concept_id, diagnosis, score_pct, feedback)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    scenario.id,
    scenario.concept_id,
    String(diagnosis),
    result.score_pct,
    result.feedback
  );

  return res.json({ scenario, ...result });
});

export default router;
