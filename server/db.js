import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcryptjs";
import Database from "better-sqlite3";

function resolveDataDir() {
  const localDir = path.resolve(process.cwd(), "data");
  try {
    fs.mkdirSync(localDir, { recursive: true });
    fs.accessSync(localDir, fs.constants.W_OK);
    return localDir;
  } catch {
    const tmpDir = path.join(os.tmpdir(), "skillpath-data");
    fs.mkdirSync(tmpDir, { recursive: true });
    return tmpDir;
  }
}

const DATA_DIR = resolveDataDir();
const DB_PATH = process.env.DB_PATH || path.join(DATA_DIR, "app.db");
export const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(DATA_DIR, "uploads");

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

export function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('trainer', 'learner', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      filename TEXT NOT NULL,
      doc_type TEXT NOT NULL,
      word_count INTEGER NOT NULL DEFAULT 0,
      video_minutes REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'processed',
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      chunk_index INTEGER NOT NULL,
      content TEXT NOT NULL,
      embedding_json TEXT NOT NULL,
      duplicate_of INTEGER REFERENCES chunks(id) ON DELETE SET NULL,
      overlap_with INTEGER REFERENCES chunks(id) ON DELETE SET NULL,
      similarity_score REAL NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS concepts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      summary TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('foundational', 'production_critical', 'advanced', 'optional')),
      difficulty REAL NOT NULL DEFAULT 1.0,
      estimated_hours REAL NOT NULL DEFAULT 1.0,
      formula_breakdown TEXT NOT NULL DEFAULT '',
      source_chunk_ids_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS concept_prereqs (
      concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
      prereq_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
      PRIMARY KEY (concept_id, prereq_id)
    );

    CREATE TABLE IF NOT EXISTS exercises (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      prompt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS learner_profiles (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      initial_weeks INTEGER NOT NULL DEFAULT 3,
      hours_per_day REAL NOT NULL DEFAULT 6.0,
      on_job_hours_week REAL NOT NULL DEFAULT 3.0,
      target_date TEXT
    );

    CREATE TABLE IF NOT EXISTS plans (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      plan_json TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      change_summary TEXT NOT NULL DEFAULT 'Initial plan generated',
      coverage_pct REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
      score_pct REAL NOT NULL,
      answers_json TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      concept_id TEXT NOT NULL REFERENCES concepts(id) ON DELETE CASCADE,
      ease REAL NOT NULL DEFAULT 2.5,
      interval_days INTEGER NOT NULL DEFAULT 1,
      due_date TEXT NOT NULL,
      last_score REAL NOT NULL DEFAULT 0,
      UNIQUE (user_id, concept_id)
    );

    CREATE TABLE IF NOT EXISTS conflicts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      concept_id TEXT,
      doc_a_name TEXT NOT NULL,
      doc_b_name TEXT NOT NULL,
      claim_a TEXT NOT NULL,
      claim_b TEXT NOT NULL,
      conflict_type TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('high', 'medium')),
      canonical_truth TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'resolved')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS incident_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scenario_id TEXT NOT NULL,
      concept_id TEXT NOT NULL,
      diagnosis TEXT NOT NULL,
      score_pct REAL NOT NULL,
      feedback TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  // Migrate existing users table if created before username / 'admin' role support
  const tableSql = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'")
    .get()?.sql || "";
  if (!tableSql.includes("'admin'") || !tableSql.includes("username")) {
    db.pragma("foreign_keys = OFF");
    db.exec(`
      CREATE TABLE users_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('trainer', 'learner', 'admin')),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      INSERT INTO users_new (id, username, name, email, password_hash, role, created_at)
      SELECT id, email, name, email, password_hash, role, created_at FROM users;
      DROP TABLE users;
      ALTER TABLE users_new RENAME TO users;
    `);
    db.pragma("foreign_keys = ON");
  }
}

export function ensureAdmin1User() {
  const existing = db
    .prepare("SELECT id FROM users WHERE lower(username) = 'admin1'")
    .get();
  if (!existing) {
    const hash = bcrypt.hashSync("admin1234", 10);
    db.prepare(
      "INSERT INTO users (username, name, email, password_hash, role) VALUES (?, ?, ?, ?, 'admin')"
    ).run("Admin1", "System Administrator", "admin1@skillpath.dev", hash);
  }
}
