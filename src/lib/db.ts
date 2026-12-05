import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { computeContentHash } from "./analyzer";
import { hashPassword, sanitizeUser } from "./auth";
import { SEED_DUPLICATES, SEED_MATERIALS, SEED_TOPICS } from "./seed-data";
import type {
  AuditLogEntry,
  DuplicateCluster,
  LearnerProgressRecord,
  LearningPath,
  Topic,
  TopicWithMaterials,
  TrainingMaterial,
  User,
} from "./types";

function resolveDataDir(): string {
  const localDir = path.join(process.cwd(), "data");
  try {
    if (!fs.existsSync(localDir)) {
      fs.mkdirSync(localDir, { recursive: true });
    }
    fs.accessSync(localDir, fs.constants.W_OK);
    return localDir;
  } catch {
    const tmpDir = path.join(os.tmpdir(), "aegisforge-data");
    if (!fs.existsSync(tmpDir)) {
      fs.mkdirSync(tmpDir, { recursive: true });
    }
    return tmpDir;
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __aegisDb: DatabaseSync | undefined;
  // eslint-disable-next-line no-var
  var __aegisSeeded: boolean | undefined;
}

export function getDb(): DatabaseSync {
  if (!globalThis.__aegisDb) {
    const dataDir = resolveDataDir();
    const dbPath = path.join(dataDir, "aegisforge.db");
    const db = new DatabaseSync(dbPath);
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA foreign_keys = ON;");
    initSchema(db);
    globalThis.__aegisDb = db;
  }
  if (!globalThis.__aegisSeeded) {
    seedIfEmpty(globalThis.__aegisDb);
    ensureAdmin1Account(globalThis.__aegisDb);
    globalThis.__aegisSeeded = true;
  }
  return globalThis.__aegisDb;
}

function initSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'engineer',
      team TEXT NOT NULL DEFAULT 'Core Engineering',
      track TEXT NOT NULL DEFAULT 'Backend Systems',
      status TEXT NOT NULL DEFAULT 'active',
      weekly_hours REAL NOT NULL DEFAULT 6,
      initial_ramp_weeks INTEGER NOT NULL DEFAULT 3,
      initial_weekly_hours REAL NOT NULL DEFAULT 6,
      ongoing_weekly_hours REAL NOT NULL DEFAULT 3,
      workload_level TEXT NOT NULL DEFAULT 'normal',
      experience_level TEXT NOT NULL DEFAULT 'novice',
      created_at TEXT NOT NULL,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS materials (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      filename TEXT NOT NULL,
      material_type TEXT NOT NULL,
      format_ext TEXT NOT NULL,
      subsystem TEXT NOT NULL,
      era_year INTEGER NOT NULL,
      source_author TEXT NOT NULL,
      file_size_bytes INTEGER NOT NULL DEFAULT 0,
      content_hash TEXT NOT NULL,
      extracted_text TEXT NOT NULL,
      summary TEXT NOT NULL,
      key_concepts_json TEXT NOT NULL DEFAULT '[]',
      estimated_minutes INTEGER NOT NULL DEFAULT 20,
      criticality_score INTEGER NOT NULL DEFAULT 60,
      criticality_tier TEXT NOT NULL DEFAULT 'core_architecture',
      duplicate_of_id TEXT,
      is_canonical INTEGER NOT NULL DEFAULT 1,
      is_archived INTEGER NOT NULL DEFAULT 0,
      analysis_status TEXT NOT NULL DEFAULT 'analyzed',
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      slug TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      subsystem TEXT NOT NULL,
      description TEXT NOT NULL,
      criticality_tier TEXT NOT NULL,
      criticality_score INTEGER NOT NULL,
      reinforcement_priority INTEGER NOT NULL DEFAULT 5,
      estimated_minutes INTEGER NOT NULL DEFAULT 25,
      prerequisite_ids_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'approved',
      order_index INTEGER NOT NULL DEFAULT 0,
      key_takeaways_json TEXT NOT NULL DEFAULT '[]',
      production_impact TEXT NOT NULL DEFAULT '',
      sample_exercise TEXT NOT NULL DEFAULT '',
      quiz_questions_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS material_topics (
      material_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      relevance_score REAL NOT NULL DEFAULT 0.8,
      coverage_role TEXT NOT NULL DEFAULT 'primary',
      PRIMARY KEY (material_id, topic_id),
      FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE,
      FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS duplicate_clusters (
      id TEXT PRIMARY KEY,
      cluster_title TEXT NOT NULL,
      primary_material_id TEXT NOT NULL,
      duplicate_material_id TEXT NOT NULL,
      similarity_score REAL NOT NULL,
      overlap_type TEXT NOT NULL,
      shared_concepts_json TEXT NOT NULL DEFAULT '[]',
      ai_recommendation TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_review',
      resolved_by TEXT,
      resolved_at TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (primary_material_id) REFERENCES materials(id) ON DELETE CASCADE,
      FOREIGN KEY (duplicate_material_id) REFERENCES materials(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS learning_paths (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      track TEXT NOT NULL,
      description TEXT NOT NULL,
      target_role TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS learning_path_items (
      id TEXT PRIMARY KEY,
      path_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      order_index INTEGER NOT NULL,
      is_mandatory INTEGER NOT NULL DEFAULT 1,
      reinforcement_interval_days INTEGER NOT NULL DEFAULT 7,
      FOREIGN KEY (path_id) REFERENCES learning_paths(id) ON DELETE CASCADE,
      FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS learner_progress (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'not_started',
      mastery_score INTEGER NOT NULL DEFAULT 0,
      time_spent_minutes INTEGER NOT NULL DEFAULT 0,
      last_reviewed_at TEXT,
      next_review_at TEXT,
      review_count INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL,
      UNIQUE (user_id, topic_id),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT NOT NULL,
      details TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  // Safe migrations for existing databases
  const userCols = db.prepare("PRAGMA table_info(users)").all() as Array<{ name: string }>;
  const colNames = new Set(userCols.map((c) => c.name));
  if (!colNames.has("initial_ramp_weeks")) {
    db.exec("ALTER TABLE users ADD COLUMN initial_ramp_weeks INTEGER NOT NULL DEFAULT 3;");
  }
  if (!colNames.has("initial_weekly_hours")) {
    db.exec("ALTER TABLE users ADD COLUMN initial_weekly_hours REAL NOT NULL DEFAULT 6;");
  }
  if (!colNames.has("ongoing_weekly_hours")) {
    db.exec("ALTER TABLE users ADD COLUMN ongoing_weekly_hours REAL NOT NULL DEFAULT 3;");
  }
  if (!colNames.has("username")) {
    db.exec("ALTER TABLE users ADD COLUMN username TEXT;");
  }
}

function ensureAdmin1Account(db: DatabaseSync): void {
  const existing = db
    .prepare("SELECT id FROM users WHERE lower(username) = 'admin1' OR lower(email) = 'admin1@aegiscore.dev'")
    .get() as { id: string } | undefined;

  if (!existing) {
    db.prepare(`
      INSERT INTO users (id, username, email, name, password_hash, role, team, track, status, weekly_hours, initial_ramp_weeks, initial_weekly_hours, ongoing_weekly_hours, workload_level, experience_level, created_at)
      VALUES (?, ?, ?, ?, ?, 'admin', 'Platform Administration', 'Backend Systems', 'active', 8, 3, 6, 3, 'normal', 'transfer', ?)
    `).run(
      "usr-admin-root",
      "Admin1",
      "admin1@aegiscore.dev",
      "Admin1",
      hashPassword("admin1234"),
      new Date().toISOString()
    );
  }
}

function seedIfEmpty(db: DatabaseSync): void {
  const countRow = db.prepare("SELECT COUNT(*) as cnt FROM users").get() as { cnt: number };
  if (countRow.cnt > 0) return;

  const now = new Date().toISOString();
  const daysAgo = (d: number) => new Date(Date.now() - d * 86400_000).toISOString();

  const insertUser = db.prepare(`
    INSERT INTO users (id, email, name, password_hash, role, team, track, status, weekly_hours, workload_level, experience_level, created_at, last_login_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertUser.run(
    "usr-admin-1",
    "admin@aegiscore.dev",
    "Elena Vance",
    hashPassword("Admin!2026"),
    "admin",
    "Platform Architecture",
    "Backend Systems",
    "active",
    8,
    "normal",
    "transfer",
    daysAgo(90),
    daysAgo(0)
  );
  insertUser.run(
    "usr-eng-1",
    "alex.rivera@aegiscore.dev",
    "Alex Rivera",
    hashPassword("Engineer!2026"),
    "engineer",
    "Telemetry Ingestion",
    "Ingestion Pipeline",
    "active",
    6,
    "normal",
    "novice",
    daysAgo(14),
    daysAgo(1)
  );
  insertUser.run(
    "usr-eng-2",
    "priya.nair@aegiscore.dev",
    "Priya Nair",
    hashPassword("Engineer!2026"),
    "engineer",
    "Site Reliability",
    "Deployment & Incident Runbooks",
    "active",
    4,
    "high",
    "intermediate",
    daysAgo(21),
    daysAgo(0)
  );
  insertUser.run(
    "usr-eng-3",
    "marcus.chen@aegiscore.dev",
    "Marcus Chen",
    hashPassword("Engineer!2026"),
    "engineer",
    "Protocol & SDK",
    "Telemetry Protocol",
    "active",
    10,
    "light",
    "novice",
    daysAgo(5),
    daysAgo(2)
  );

  const insertMaterial = db.prepare(`
    INSERT INTO materials (
      id, title, filename, material_type, format_ext, subsystem, era_year, source_author,
      file_size_bytes, content_hash, extracted_text, summary, key_concepts_json,
      estimated_minutes, criticality_score, criticality_tier, duplicate_of_id,
      is_canonical, is_archived, analysis_status, uploaded_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'analyzed', 'usr-admin-1', ?, ?)
  `);

  for (const m of SEED_MATERIALS) {
    insertMaterial.run(
      m.id,
      m.title,
      m.filename,
      m.materialType,
      m.formatExt,
      m.subsystem,
      m.eraYear,
      m.sourceAuthor,
      m.fileSizeBytes,
      computeContentHash(m.extractedText),
      m.extractedText,
      m.summary,
      JSON.stringify(m.keyConcepts),
      m.estimatedMinutes,
      m.criticalityScore,
      m.criticalityTier,
      m.duplicateOfId,
      m.isCanonical ? 1 : 0,
      m.isArchived ? 1 : 0,
      daysAgo(10),
      now
    );
  }

  const insertTopic = db.prepare(`
    INSERT INTO topics (
      id, slug, title, subsystem, description, criticality_tier, criticality_score,
      reinforcement_priority, estimated_minutes, prerequisite_ids_json, status, order_index,
      key_takeaways_json, production_impact, sample_exercise, quiz_questions_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMatTopic = db.prepare(`
    INSERT INTO material_topics (material_id, topic_id, relevance_score, coverage_role)
    VALUES (?, ?, ?, ?)
  `);

  for (const t of SEED_TOPICS) {
    insertTopic.run(
      t.id,
      t.slug,
      t.title,
      t.subsystem,
      t.description,
      t.criticalityTier,
      t.criticalityScore,
      t.reinforcementPriority,
      t.estimatedMinutes,
      JSON.stringify(t.prerequisiteIds),
      t.status,
      t.orderIndex,
      JSON.stringify(t.keyTakeaways),
      t.productionImpact,
      t.sampleExercise,
      JSON.stringify(t.quizQuestions),
      daysAgo(9),
      now
    );
    for (const link of t.materialLinks) {
      insertMatTopic.run(link.materialId, t.id, link.relevanceScore, link.coverageRole);
    }
  }

  const insertDup = db.prepare(`
    INSERT INTO duplicate_clusters (
      id, cluster_title, primary_material_id, duplicate_material_id,
      similarity_score, overlap_type, shared_concepts_json, ai_recommendation,
      status, resolved_by, resolved_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const d of SEED_DUPLICATES) {
    const resolved = d.status !== "pending_review";
    insertDup.run(
      d.id,
      d.clusterTitle,
      d.primaryMaterialId,
      d.duplicateMaterialId,
      d.similarityScore,
      d.overlapType,
      JSON.stringify(d.sharedConcepts),
      d.aiRecommendation,
      d.status,
      resolved ? "usr-admin-1" : null,
      resolved ? daysAgo(3) : null,
      daysAgo(8)
    );
  }

  // Seed default learning paths
  db.prepare(`
    INSERT INTO learning_paths (id, title, track, description, target_role, is_default, status, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    "path-day1-core",
    "Fast-Track Production Readiness",
    "Backend Systems",
    "Prioritizes 3-tier mental models, ring-buffer backpressure, Raft durability, mTLS rotation, and safe canary rollbacks before historical legacy context.",
    "Novice Systems Engineer",
    1,
    "active",
    "usr-admin-1",
    daysAgo(9)
  );

  db.prepare(`
    INSERT INTO learning_paths (id, title, track, description, target_role, is_default, status, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    "path-sre-oncall",
    "SRE & Incident Command Fast-Track",
    "Deployment & Incident Runbooks",
    "Focused path for engineers entering on-call rotations: split-brain safety, load-shedding flags, and retry-storm mitigation.",
    "Site Reliability Engineer",
    0,
    "active",
    "usr-admin-1",
    daysAgo(7)
  );

  const insertPathItem = db.prepare(`
    INSERT INTO learning_path_items (id, path_id, topic_id, order_index, is_mandatory, reinforcement_interval_days)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  SEED_TOPICS.forEach((t, idx) => {
    insertPathItem.run(
      `lpi-core-${idx + 1}`,
      "path-day1-core",
      t.id,
      idx + 1,
      t.criticalityTier === "legacy_reference" ? 0 : 1,
      t.criticalityTier === "production_critical" ? 5 : 10
    );
  });

  ["top-system-map", "top-backpressure", "top-raft-quorum", "top-canary-rollback", "top-mtls-identity"].forEach(
    (tid, idx) => {
      insertPathItem.run(`lpi-sre-${idx + 1}`, "path-sre-oncall", tid, idx + 1, 1, 5);
    }
  );

  // Seed learner progress so dashboards & admin tracking feel alive immediately
  const insertProg = db.prepare(`
    INSERT INTO learner_progress (id, user_id, topic_id, status, mastery_score, time_spent_minutes, last_reviewed_at, next_review_at, review_count, notes, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Alex Rivera: completed topology (needs reinforcement due to 78% score), in progress on backpressure
  insertProg.run("prog-1", "usr-eng-1", "top-system-map", "needs_reinforcement", 78, 32, daysAgo(8), daysAgo(1), 1, "Review v4 gRPC port vs legacy 2016 slide deck.", daysAgo(1));
  insertProg.run("prog-2", "usr-eng-1", "top-backpressure", "in_progress", 45, 18, daysAgo(1), null, 0, "Walking through collector_backpressure_demo.py.", daysAgo(1));

  // Priya Nair: strong progress on critical items
  insertProg.run("prog-3", "usr-eng-2", "top-system-map", "completed", 95, 25, daysAgo(12), daysAgo(-10), 2, "", daysAgo(12));
  insertProg.run("prog-4", "usr-eng-2", "top-backpressure", "completed", 92, 35, daysAgo(9), daysAgo(-4), 1, "", daysAgo(9));
  insertProg.run("prog-5", "usr-eng-2", "top-raft-quorum", "completed", 88, 42, daysAgo(4), daysAgo(-6), 1, "Saved OneNote WAL commands.", daysAgo(4));
  insertProg.run("prog-6", "usr-eng-2", "top-canary-rollback", "in_progress", 60, 15, daysAgo(1), null, 0, "", daysAgo(1));

  // Marcus Chen: just started
  insertProg.run("prog-7", "usr-eng-3", "top-system-map", "completed", 100, 28, daysAgo(2), daysAgo(-12), 1, "", daysAgo(2));

  // Audit log entries
  const insertAudit = db.prepare(`
    INSERT INTO audit_logs (id, actor_id, actor_name, action, target_type, target_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertAudit.run("aud-1", "usr-admin-1", "Elena Vance", "DEDUPLICATE_MERGE", "duplicate_cluster", "dup-cluster-1", "Merged exact copy of Ingestion Backpressure Policy v3 into canonical document.", daysAgo(3));
  insertAudit.run("aud-2", "usr-admin-1", "Elena Vance", "LINK_SUPPLEMENT", "duplicate_cluster", "dup-cluster-3", "Linked Sev-1 Postmortem VTT transcript as a fast-skim supplement to MP4 video.", daysAgo(3));
  insertAudit.run("aud-3", "usr-admin-1", "Elena Vance", "APPROVE_PATH", "learning_path", "path-day1-core", "Published Fast-Track Production Readiness path for novice engineers.", daysAgo(7));
}

function mapMaterialRow(row: Record<string, unknown>): TrainingMaterial {
  return {
    id: String(row.id),
    title: String(row.title),
    filename: String(row.filename),
    materialType: row.material_type as TrainingMaterial["materialType"],
    formatExt: String(row.format_ext),
    subsystem: String(row.subsystem),
    eraYear: Number(row.era_year),
    sourceAuthor: String(row.source_author),
    fileSizeBytes: Number(row.file_size_bytes),
    contentHash: String(row.content_hash),
    extractedText: String(row.extracted_text),
    summary: String(row.summary),
    keyConcepts: JSON.parse(String(row.key_concepts_json || "[]")),
    estimatedMinutes: Number(row.estimated_minutes),
    criticalityScore: Number(row.criticality_score),
    criticalityTier: row.criticality_tier as TrainingMaterial["criticalityTier"],
    duplicateOfId: row.duplicate_of_id ? String(row.duplicate_of_id) : null,
    isCanonical: Boolean(row.is_canonical),
    isArchived: Boolean(row.is_archived),
    analysisStatus: row.analysis_status as TrainingMaterial["analysisStatus"],
    uploadedBy: String(row.uploaded_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapTopicRow(row: Record<string, unknown>): Topic {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    subsystem: String(row.subsystem),
    description: String(row.description),
    criticalityTier: row.criticality_tier as Topic["criticalityTier"],
    criticalityScore: Number(row.criticality_score),
    reinforcementPriority: Number(row.reinforcement_priority),
    estimatedMinutes: Number(row.estimated_minutes),
    prerequisiteIds: JSON.parse(String(row.prerequisite_ids_json || "[]")),
    status: row.status as Topic["status"],
    orderIndex: Number(row.order_index),
    keyTakeaways: JSON.parse(String(row.key_takeaways_json || "[]")),
    productionImpact: String(row.production_impact),
    sampleExercise: String(row.sample_exercise),
    quizQuestions: JSON.parse(String(row.quiz_questions_json || "[]")),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function getUserByEmail(identifier: string): { user: User; passwordHash: string } | null {
  const db = getDb();
  const clean = identifier.trim();
  const row = db
    .prepare(
      "SELECT * FROM users WHERE lower(email) = lower(?) OR lower(username) = lower(?)"
    )
    .get(clean, clean) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    user: sanitizeUser(row),
    passwordHash: String(row.password_hash),
  };
}

export function getUserById(id: string): User | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? sanitizeUser(row) : null;
}

export function listAllUsers(): User[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM users ORDER BY created_at DESC").all() as Record<
    string,
    unknown
  >[];
  return rows.map(sanitizeUser);
}

export function listMaterials(includeArchived = true): TrainingMaterial[] {
  const db = getDb();
  const sql = includeArchived
    ? "SELECT * FROM materials ORDER BY era_year DESC, criticality_score DESC"
    : "SELECT * FROM materials WHERE is_archived = 0 ORDER BY era_year DESC, criticality_score DESC";
  const rows = db.prepare(sql).all() as Record<string, unknown>[];
  return rows.map(mapMaterialRow);
}

export function listTopics(includeAllStatuses = false): TopicWithMaterials[] {
  const db = getDb();
  const sql = includeAllStatuses
    ? "SELECT * FROM topics ORDER BY order_index ASC, criticality_score DESC"
    : "SELECT * FROM topics WHERE status = 'approved' ORDER BY order_index ASC, criticality_score DESC";
  const topicRows = db.prepare(sql).all() as Record<string, unknown>[];

  const linkStmt = db.prepare(`
    SELECT m.id, m.title, m.filename, m.material_type, m.era_year, m.estimated_minutes,
           m.is_canonical, m.is_archived, m.summary, mt.coverage_role, mt.relevance_score
    FROM material_topics mt
    JOIN materials m ON m.id = mt.material_id
    WHERE mt.topic_id = ?
    ORDER BY mt.relevance_score DESC
  `);

  return topicRows.map((row) => {
    const topic = mapTopicRow(row);
    const matRows = linkStmt.all(topic.id) as Record<string, unknown>[];
    return {
      ...topic,
      materials: matRows.map((mr) => ({
        id: String(mr.id),
        title: String(mr.title),
        filename: String(mr.filename),
        materialType: mr.material_type as TrainingMaterial["materialType"],
        eraYear: Number(mr.era_year),
        estimatedMinutes: Number(mr.estimated_minutes),
        isCanonical: Boolean(mr.is_canonical),
        isArchived: Boolean(mr.is_archived),
        coverageRole: mr.coverage_role as "primary" | "supplement" | "legacy_overlap",
        relevanceScore: Number(mr.relevance_score),
        summary: String(mr.summary),
      })),
    };
  });
}

export function listDuplicateClusters(): DuplicateCluster[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM duplicate_clusters ORDER BY CASE WHEN status = 'pending_review' THEN 0 ELSE 1 END, similarity_score DESC")
    .all() as Record<string, unknown>[];

  const mats = new Map(listMaterials(true).map((m) => [m.id, m]));

  return rows.map((row) => ({
    id: String(row.id),
    clusterTitle: String(row.cluster_title),
    primaryMaterialId: String(row.primary_material_id),
    duplicateMaterialId: String(row.duplicate_material_id),
    similarityScore: Number(row.similarity_score),
    overlapType: row.overlap_type as DuplicateCluster["overlapType"],
    sharedConcepts: JSON.parse(String(row.shared_concepts_json || "[]")),
    aiRecommendation: String(row.ai_recommendation),
    status: row.status as DuplicateCluster["status"],
    resolvedBy: row.resolved_by ? String(row.resolved_by) : null,
    resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
    createdAt: String(row.created_at),
    primaryMaterial: mats.get(String(row.primary_material_id)),
    duplicateMaterial: mats.get(String(row.duplicate_material_id)),
  }));
}

export function listProgressForUser(userId: string): LearnerProgressRecord[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM learner_progress WHERE user_id = ?")
    .all(userId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    topicId: String(r.topic_id),
    status: r.status as LearnerProgressRecord["status"],
    masteryScore: Number(r.mastery_score),
    timeSpentMinutes: Number(r.time_spent_minutes),
    lastReviewedAt: r.last_reviewed_at ? String(r.last_reviewed_at) : null,
    nextReviewAt: r.next_review_at ? String(r.next_review_at) : null,
    reviewCount: Number(r.review_count),
    notes: String(r.notes ?? ""),
    updatedAt: String(r.updated_at),
  }));
}

export function listAllProgress(): LearnerProgressRecord[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM learner_progress").all() as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    topicId: String(r.topic_id),
    status: r.status as LearnerProgressRecord["status"],
    masteryScore: Number(r.mastery_score),
    timeSpentMinutes: Number(r.time_spent_minutes),
    lastReviewedAt: r.last_reviewed_at ? String(r.last_reviewed_at) : null,
    nextReviewAt: r.next_review_at ? String(r.next_review_at) : null,
    reviewCount: Number(r.review_count),
    notes: String(r.notes ?? ""),
    updatedAt: String(r.updated_at),
  }));
}

export function listLearningPaths(): LearningPath[] {
  const db = getDb();
  const pathRows = db
    .prepare("SELECT * FROM learning_paths ORDER BY is_default DESC, created_at DESC")
    .all() as Record<string, unknown>[];
  const itemStmt = db.prepare(
    "SELECT * FROM learning_path_items WHERE path_id = ? ORDER BY order_index ASC"
  );
  const topicsMap = new Map(listTopics(true).map((t) => [t.id, t]));

  return pathRows.map((p) => {
    const itemRows = itemStmt.all(String(p.id)) as Record<string, unknown>[];
    return {
      id: String(p.id),
      title: String(p.title),
      track: String(p.track),
      description: String(p.description),
      targetRole: String(p.target_role),
      isDefault: Boolean(p.is_default),
      status: p.status as LearningPath["status"],
      createdBy: String(p.created_by),
      createdAt: String(p.created_at),
      items: itemRows.map((it) => ({
        id: String(it.id),
        topicId: String(it.topic_id),
        orderIndex: Number(it.order_index),
        isMandatory: Boolean(it.is_mandatory),
        reinforcementIntervalDays: Number(it.reinforcement_interval_days),
        topic: topicsMap.get(String(it.topic_id)),
      })),
    };
  });
}

export function listAuditLogs(limit = 30): AuditLogEntry[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?")
    .all(limit) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    actorId: String(r.actor_id),
    actorName: String(r.actor_name),
    action: String(r.action),
    targetType: String(r.target_type),
    targetId: String(r.target_id),
    details: String(r.details),
    createdAt: String(r.created_at),
  }));
}

export function recordAudit(
  actorId: string,
  actorName: string,
  action: string,
  targetType: string,
  targetId: string,
  details: string
): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO audit_logs (id, actor_id, actor_name, action, target_type, target_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    `aud-${crypto.randomUUID().slice(0, 10)}`,
    actorId,
    actorName,
    action,
    targetType,
    targetId,
    details,
    new Date().toISOString()
  );
}
