import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api-auth";
import { getDb, listMaterials, listProgressForUser, listTopics } from "@/lib/db";
import { generateAdaptiveLearningPlan } from "@/lib/planner";
import type { ProgressStatus } from "@/lib/types";

export async function POST(req: Request) {
  const auth = await requireApiUser();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const topicId = String(body.topicId ?? "").trim();
    const action = String(body.action ?? "update"); // 'start' | 'complete' | 'submit_quiz' | 'reinforce' | 'note'
    const minutesDelta = Math.max(0, Math.min(240, Number(body.minutesSpent ?? 0)));
    const notes = typeof body.notes === "string" ? body.notes : undefined;

    const topics = listTopics(true);
    const topic = topics.find((t) => t.id === topicId);
    if (!topic) {
      return NextResponse.json({ error: "Topic not found." }, { status: 404 });
    }

    const db = getDb();
    const existing = db
      .prepare("SELECT * FROM learner_progress WHERE user_id = ? AND topic_id = ?")
      .get(auth.user.id, topicId) as Record<string, unknown> | undefined;

    const now = new Date().toISOString();
    let status: ProgressStatus =
      (existing?.status as ProgressStatus) ?? "not_started";
    let masteryScore = Number(existing?.mastery_score ?? 0);
    let timeSpent = Number(existing?.time_spent_minutes ?? 0) + minutesDelta;
    let reviewCount = Number(existing?.review_count ?? 0);
    let nextReviewAt: string | null = existing?.next_review_at
      ? String(existing.next_review_at)
      : null;
    let savedNotes = notes !== undefined ? notes : String(existing?.notes ?? "");

    let quizFeedback: {
      score: number;
      correctCount: number;
      total: number;
      passed: boolean;
    } | null = null;

    if (action === "start" && status === "not_started") {
      status = "in_progress";
    } else if (action === "submit_quiz" && Array.isArray(body.answers)) {
      const answers = body.answers as number[];
      const questions = topic.quizQuestions;
      let correct = 0;
      questions.forEach((q, idx) => {
        if (answers[idx] === q.correctIndex) correct += 1;
      });
      const score =
        questions.length > 0 ? Math.round((correct / questions.length) * 100) : 100;
      masteryScore = Math.max(masteryScore, score);
      reviewCount += 1;
      const passed = score >= 75;
      status = passed ? "completed" : "needs_reinforcement";
      const daysUntilReview = passed
        ? topic.criticalityTier === "production_critical"
          ? 7
          : 14
        : 2;
      nextReviewAt = new Date(Date.now() + daysUntilReview * 86400_000).toISOString();
      timeSpent = Math.max(timeSpent, Math.round(topic.estimatedMinutes * 0.7));
      quizFeedback = {
        score,
        correctCount: correct,
        total: questions.length,
        passed,
      };
    } else if (action === "complete") {
      status = "completed";
      masteryScore = Math.max(masteryScore, 88);
      reviewCount += 1;
      const days = topic.criticalityTier === "production_critical" ? 7 : 14;
      nextReviewAt = new Date(Date.now() + days * 86400_000).toISOString();
      timeSpent = Math.max(timeSpent, topic.estimatedMinutes);
    } else if (action === "reinforce") {
      status = "completed";
      masteryScore = Math.min(100, Math.max(masteryScore, 85) + 8);
      reviewCount += 1;
      nextReviewAt = new Date(Date.now() + 14 * 86400_000).toISOString();
    }

    if (existing) {
      db.prepare(`
        UPDATE learner_progress
        SET status = ?, mastery_score = ?, time_spent_minutes = ?, last_reviewed_at = ?,
            next_review_at = ?, review_count = ?, notes = ?, updated_at = ?
        WHERE id = ?
      `).run(
        status,
        masteryScore,
        timeSpent,
        now,
        nextReviewAt,
        reviewCount,
        savedNotes,
        now,
        String(existing.id)
      );
    } else {
      db.prepare(`
        INSERT INTO learner_progress (
          id, user_id, topic_id, status, mastery_score, time_spent_minutes,
          last_reviewed_at, next_review_at, review_count, notes, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        `prog-${crypto.randomUUID().slice(0, 10)}`,
        auth.user.id,
        topicId,
        status,
        masteryScore,
        timeSpent,
        now,
        nextReviewAt,
        reviewCount,
        savedNotes,
        now
      );
    }

    const updatedProgress = listProgressForUser(auth.user.id);
    const plan = generateAdaptiveLearningPlan(
      auth.user,
      listTopics(false),
      updatedProgress,
      listMaterials(true)
    );

    return NextResponse.json({
      progress: updatedProgress,
      plan,
      quizFeedback,
    });
  } catch {
    return NextResponse.json({ error: "Failed to record progress." }, { status: 500 });
  }
}
