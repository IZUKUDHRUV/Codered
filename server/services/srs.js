import { db } from "../db.js";
import { getAllConcepts } from "./concepts.js";
import { computeSchedule } from "./scheduler.js";

const SM2_INTERVALS = [1, 3, 7, 14];

function nextDueDate(days) {
  return new Date(Date.now() + days * 86400_000).toISOString().slice(0, 10);
}

// R7: SM-2 review scheduler + adaptive plan versioning
export function saveUserPlan(userId, changeSummary = "Plan updated", extra = {}) {
  const profile =
    db.prepare("SELECT * FROM learner_profiles WHERE user_id = ?").get(userId) || {
      user_id: userId,
      initial_weeks: 3,
      hours_per_day: 6,
      on_job_hours_week: 3,
      target_date: null,
    };

  const concepts = getAllConcepts();
  const reviews = db.prepare("SELECT * FROM reviews WHERE user_id = ?").all(userId);
  const masteredIds = new Set(reviews.filter((r) => r.last_score > 85).map((r) => r.concept_id));
  const struggleIds = new Set(reviews.filter((r) => r.last_score < 60).map((r) => r.concept_id));

  const plan = computeSchedule({
    concepts,
    profile,
    masteredIds,
    struggleIds,
    pulledForwardId: extra.pulledForwardId || null,
  });

  const latest = db
    .prepare("SELECT MAX(version) as v FROM plans WHERE user_id = ?")
    .get(userId);
  const nextVersion = (latest?.v || 0) + 1;

  db.prepare(`
    INSERT INTO plans (user_id, plan_json, version, change_summary, coverage_pct)
    VALUES (?, ?, ?, ?, ?)
  `).run(userId, JSON.stringify(plan), nextVersion, changeSummary, plan.coverage_pct);

  return { plan, version: nextVersion, change_summary: changeSummary };
}

export function getLatestPlan(userId) {
  const row = db
    .prepare("SELECT * FROM plans WHERE user_id = ? ORDER BY version DESC LIMIT 1")
    .get(userId);
  if (!row) {
    return saveUserPlan(userId, "Initial adaptive learning plan generated");
  }
  return {
    plan: JSON.parse(row.plan_json),
    version: row.version,
    change_summary: row.change_summary,
    created_at: row.created_at,
  };
}

export function recordQuizAndAdapt(userId, conceptId, scorePct, answers) {
  db.prepare(`
    INSERT INTO quiz_attempts (user_id, concept_id, score_pct, answers_json)
    VALUES (?, ?, ?, ?)
  `).run(userId, conceptId, scorePct, JSON.stringify(answers));

  const existingReview = db
    .prepare("SELECT * FROM reviews WHERE user_id = ? AND concept_id = ?")
    .get(userId, conceptId);

  let ease = existingReview?.ease || 2.5;
  let intervalDays = 1;

  if (scorePct < 60) {
    ease = Math.max(1.3, Number((ease - 0.3).toFixed(2)));
    intervalDays = 1; // immediate next-day SM-2 review
  } else if (scorePct <= 85) {
    const idx = SM2_INTERVALS.indexOf(existingReview?.interval_days || 1);
    intervalDays = SM2_INTERVALS[Math.min(SM2_INTERVALS.length - 1, Math.max(0, idx + 1))];
  } else {
    ease = Number(Math.min(2.8, ease + 0.1).toFixed(2));
    const idx = SM2_INTERVALS.indexOf(existingReview?.interval_days || 1);
    intervalDays = SM2_INTERVALS[Math.min(SM2_INTERVALS.length - 1, Math.max(1, idx + 1))];
  }

  const dueDate = nextDueDate(intervalDays);
  db.prepare(`
    INSERT INTO reviews (user_id, concept_id, ease, interval_days, due_date, last_score)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, concept_id) DO UPDATE SET
      ease = excluded.ease,
      interval_days = excluded.interval_days,
      due_date = excluded.due_date,
      last_score = excluded.last_score
  `).run(userId, conceptId, ease, intervalDays, dueDate, scorePct);

  const concept = db.prepare("SELECT name FROM concepts WHERE id = ?").get(conceptId);
  const conceptName = concept?.name || conceptId;

  let changeSummary = `Completed check-in for "${conceptName}" (${Math.round(scorePct)}%).`;
  let pulledForwardId = null;

  if (scorePct < 60) {
    changeSummary = `Scored ${Math.round(scorePct)}% on "${conceptName}" — scheduled review in 1d and pushed dependent concepts back.`;
  } else if (scorePct > 85) {
    // Find next unmastered concept to pull forward
    const nextConcept = db
      .prepare(`
        SELECT c.id, c.name FROM concepts c
        WHERE c.id != ? AND c.id NOT IN (SELECT concept_id FROM reviews WHERE user_id = ? AND last_score > 85)
        LIMIT 1
      `)
      .get(conceptId, userId);
    if (nextConcept) pulledForwardId = nextConcept.id;
    changeSummary = `Mastered "${conceptName}" (${Math.round(scorePct)}%) — next review in ${intervalDays}d${nextConcept ? ` and pulled "${nextConcept.name}" forward` : ""}.`;
  } else {
    changeSummary = `Passed "${conceptName}" (${Math.round(scorePct)}%) — spaced review set for ${intervalDays}d.`;
  }

  const updated = saveUserPlan(userId, changeSummary, { pulledForwardId });
  return {
    score_pct: scorePct,
    interval_days: intervalDays,
    due_date: dueDate,
    ease,
    ...updated,
  };
}
