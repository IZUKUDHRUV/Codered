import bcrypt from "bcryptjs";
import { db } from "./db.js";
import { chunkAndDedupeDocument } from "./services/dedupe.js";
import { resolveConflict, scanAndRecordConflicts } from "./services/conflicts.js";
import { estimateConceptHours } from "./services/estimate.js";
import { saveUserPlan } from "./services/srs.js";

// Legacy "Payment Processing System": 10 mixed-format docs with deliberate duplicates,
// 1 trainer, 2 learners (3wk+3h/wk vs 1wk+2h/wk). Runs automatically when DB is empty.
const SEED_DOCS = [
  {
    title: "Payment Gateway Architecture Overview",
    filename: "Payment_Gateway_Architecture_2024.pdf",
    doc_type: "pdf",
    video_minutes: 45,
    content:
      "The Payment Processing System routes card authorizations through three stages: API Ingress Validator, Ledger State Machine, and Acquirer Settlement Adapter. Every payment intent moves strictly from PENDING to AUTHORIZED, CAPTURED, or FAILED inside ACID PostgreSQL transactions so balances never drift under concurrent retries.",
  },
  {
    title: "Payment Gateway Deck 2019 (Duplicate Copy)",
    filename: "Payment_Gateway_Architecture_2019.pptx",
    doc_type: "pptx",
    video_minutes: 0,
    content:
      "The Payment Processing System routes card authorizations through three stages: API Ingress Validator, Ledger State Machine, and Acquirer Settlement Adapter. Every payment intent moves strictly from PENDING to AUTHORIZED, CAPTURED, or FAILED inside ACID PostgreSQL transactions so balances never drift under concurrent retries.",
  },
  {
    title: "Idempotency Keys & Double-Charge Prevention",
    filename: "Idempotency_Double_Charge_Spec.docx",
    doc_type: "docx",
    video_minutes: 30,
    content:
      "All POST /charges requests MUST supply a client-generated UUID Idempotency-Key header. The gateway stores the request payload SHA-256 and serialized response in Redis + Postgres for 24 hours. Duplicate retries with an identical key return the cached authorization instead of charging the cardholder twice during mobile network timeouts.",
  },
  {
    title: "OneNote Export: Idempotency Quick Notes (Overlap)",
    filename: "OneNote_Idempotency_Notes.html",
    doc_type: "onenote",
    video_minutes: 0,
    content:
      "All POST /charges requests MUST supply a client-generated UUID Idempotency-Key header. The gateway stores the request payload SHA-256 and serialized response in Redis + Postgres for 24 hours. Never skip idempotency locks on retry loops.",
  },
  {
    title: "Webhook Signature Verification & Replay Protection",
    filename: "Webhook_HMAC_Verification.vtt",
    doc_type: "transcript",
    video_minutes: 45,
    content:
      "Acquirer webhooks arrive asynchronously over untrusted networks. Handlers must verify the HMAC-SHA256 X-Signature header using constant-time comparison and reject timestamps older than 300 seconds to prevent replay attacks before updating invoice settlement status.",
  },
  {
    title: "Acquirer Webhook Walkthrough Video",
    filename: "Webhook_Walkthrough_2025.mp4",
    doc_type: "video",
    video_minutes: 45,
    content:
      "Recorded walkthrough demonstrating live webhook payload verification, dead-letter queue replay, and handling out-of-order settlement callbacks.",
  },
  {
    title: "Sample Program: Idempotent Charge Handler",
    filename: "charge_handler_sample.js",
    doc_type: "code",
    video_minutes: 0,
    content:
      "export async function handleCharge(req, db) { const key = req.headers['idempotency-key']; if (!key) throw new Error('Missing Idempotency-Key'); return db.withTransaction(async tx => { const existing = await tx.findKey(key); if (existing) return existing.response; return tx.authorizeAndPersist(req.body, key); }); }",
  },
  {
    title: "PCI-DSS Tokenization & Vault Isolation",
    filename: "PCI_Tokenization_Vault_2023.pdf",
    doc_type: "pdf",
    video_minutes: 40,
    content:
      "Raw PANs and CVVs never touch core application logs or primary SQL tables. Edge tokenization swaps card data for opaque vault tokens (tok_live_*) inside the isolated CDE enclave before passing requests downstream.",
  },
  {
    title: "Nightly Ledger Reconciliation & Batch Settlement",
    filename: "Ledger_Reconciliation_Tuning.docx",
    doc_type: "docx",
    video_minutes: 90,
    content:
      "At 02:00 UTC the batch reconciler compares internal double-entry ledger postings against acquirer SFTP clearing files, partitioning queries by settlement_date and flagging penny-rounding discrepancies above $0.01 across multi-currency shards.",
  },
  {
    title: "Legacy 2009 SOAP XML Clearing Wrapper (Deprecated)",
    filename: "Legacy_SOAP_Clearing_2009.pdf",
    doc_type: "pdf",
    video_minutes: 60,
    content:
      "Historical documentation for the deprecated 2009 SOAP XML batch adapter. Legacy webhook callbacks allowed 900 seconds replay drift. Only retained for archival audit log replay; all active merchants use REST/JSON v3.",
  },
  {
    title: "Legacy 2009 SOAP Clearing Notes (Duplicate)",
    filename: "Legacy_SOAP_Notes_Copy.docx",
    doc_type: "docx",
    video_minutes: 0,
    content:
      "Historical documentation for the deprecated 2009 SOAP XML batch adapter. Legacy webhook callbacks allowed 900 seconds replay drift. Only retained for archival audit log replay; all active merchants use REST/JSON v3.",
  },
];

const SEED_CONCEPTS = [
  {
    id: "payment-state-machine",
    name: "Payment State Machine & ACID Ledger",
    summary:
      "Understand the 3-stage gateway pipeline and strict PENDING → AUTHORIZED → CAPTURED/FAILED transitions backed by ACID transactions.",
    category: "foundational",
    difficulty: 1.0,
    prerequisites: [],
    docIndex: 0,
    exercises: [
      {
        title: "Trace an Authorization State Transition",
        prompt: "Walk through PENDING -> AUTHORIZED -> CAPTURED and verify why backward transitions are rejected.",
      },
      {
        title: "Concurrent Balance Lock Lab",
        prompt: "Simulate two simultaneous capture calls on the same payment_intent_id and verify row-level locking.",
      },
    ],
  },
  {
    id: "idempotency-keys",
    name: "Idempotency Keys & Double-Charge Prevention",
    summary:
      "Enforce UUID Idempotency-Key locks and SHA-256 request digests so network retries never charge a cardholder twice.",
    category: "production_critical",
    difficulty: 1.3,
    prerequisites: ["payment-state-machine"],
    docIndex: 2,
    exercises: [
      {
        title: "Run Idempotent Charge Handler",
        prompt: "Inspect charge_handler_sample.js and simulate two concurrent POST /charges calls sharing the same key.",
      },
      {
        title: "Payload Mismatch 409 Check",
        prompt: "Replay an Idempotency-Key with a different amount and assert the gateway returns HTTP 409 Conflict.",
      },
    ],
  },
  {
    id: "pci-tokenization",
    name: "PCI-DSS Tokenization & Log Redaction",
    summary:
      "Isolate raw card numbers inside the CDE vault using opaque tok_live_* tokens and scrub sensitive fields from telemetry.",
    category: "production_critical",
    difficulty: 1.3,
    prerequisites: ["payment-state-machine"],
    docIndex: 7,
    exercises: [
      {
        title: "Audit Log Scrubber Rules",
        prompt: "Verify that PAN and CVV patterns are masked before structured logs leave the ingress tier.",
      },
      {
        title: "Vault Token Exchange Drill",
        prompt: "Trace a tok_live_* lookup inside the isolated CDE boundary without exposing raw PANs.",
      },
    ],
  },
  {
    id: "webhook-hmac",
    name: "Webhook HMAC Verification & Replay Defense",
    summary:
      "Validate X-Signature digests in constant time and reject stale timestamps (>300s) before mutating settlement records.",
    category: "production_critical",
    difficulty: 1.3,
    prerequisites: ["idempotency-keys"],
    docIndex: 4,
    exercises: [
      {
        title: "Replay Attack Mitigation Lab",
        prompt: "Send a captured webhook payload with a 6-minute-old timestamp and confirm the handler rejects it with 401.",
      },
      {
        title: "Dead-Letter Replay Verification",
        prompt: "Reprocess a signed out-of-order settlement callback safely using sequence checks.",
      },
    ],
  },
  {
    id: "ledger-reconciliation",
    name: "Nightly Ledger Reconciliation & Partitioning",
    summary:
      "Compare internal double-entry postings against acquirer SFTP clearing files partitioned by settlement_date.",
    category: "advanced",
    difficulty: 1.6,
    prerequisites: ["payment-state-machine", "webhook-hmac"],
    docIndex: 8,
    exercises: [
      {
        title: "Detect a $0.02 Settlement Drift",
        prompt: "Run a reconciliation diff query between ledger_entries and mock acquirer clearing CSV rows.",
      },
      {
        title: "Partitioned Batch Query Benchmark",
        prompt: "Verify settlement_date partition pruning keeps nightly batch latency under SLA.",
      },
      {
        title: "Multi-Currency Rounding Audit",
        prompt: "Check JPY vs USD minor-unit conversions during batch clearing.",
      },
    ],
  },
  {
    id: "legacy-soap-wrapper",
    name: "2009 SOAP XML Clearing Wrapper (Legacy)",
    summary:
      "Historical context on the deprecated 2009 XML batch adapter kept strictly for archival audit log replay.",
    category: "optional",
    difficulty: 1.0,
    prerequisites: ["payment-state-machine"],
    docIndex: 9,
    exercises: [
      {
        title: "Identify Legacy Audit Flags",
        prompt: "Locate the read-only flag preventing new merchants from routing to the 2009 SOAP endpoint.",
      },
      {
        title: "Archival Replay Smoke Test",
        prompt: "Replay one 2009 XML settlement fixture in read-only audit mode.",
      },
    ],
  },
];

export async function seedIfEmpty() {
  const userCount = db.prepare("SELECT COUNT(*) as cnt FROM users").get().cnt;
  if (userCount > 0) return;

  const hashPass = (pw) => bcrypt.hashSync(pw, 10);
  const insUser = db.prepare(
    "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)"
  );

  // 1 Trainer + 2 Learners
  insUser.run("Elena Vance (Trainer)", "trainer@skillpath.dev", hashPass("trainer123"), "trainer");
  const l1 = insUser.run("Alex Rivera (3wk + 3h/wk)", "alex@skillpath.dev", hashPass("learner123"), "learner");
  const l2 = insUser.run("Priya Nair (1wk + 2h/wk)", "priya@skillpath.dev", hashPass("learner123"), "learner");

  db.prepare(
    "INSERT INTO learner_profiles (user_id, initial_weeks, hours_per_day, on_job_hours_week) VALUES (?, ?, ?, ?)"
  ).run(l1.lastInsertRowid, 3, 6, 3);

  db.prepare(
    "INSERT INTO learner_profiles (user_id, initial_weeks, hours_per_day, on_job_hours_week) VALUES (?, ?, ?, ?)"
  ).run(l2.lastInsertRowid, 1, 0.5, 2);

  // Ingest 10 mixed-format docs and run R2 deduplication
  const docChunkIds = [];
  for (const d of SEED_DOCS) {
    const wc = d.content.split(/\s+/).filter(Boolean).length;
    const info = db
      .prepare(
        "INSERT INTO documents (title, filename, doc_type, word_count, video_minutes, status) VALUES (?, ?, ?, ?, ?, 'processed')"
      )
      .run(d.title, d.filename, d.doc_type, wc, d.video_minutes);
    await chunkAndDedupeDocument(info.lastInsertRowid, d.content);
    const rows = db
      .prepare("SELECT id FROM chunks WHERE document_id = ?")
      .all(info.lastInsertRowid)
      .map((r) => r.id);
    docChunkIds.push(rows);
  }

  // Insert structured concepts, prereqs, exercises with R4 estimates
  const insConcept = db.prepare(`
    INSERT INTO concepts (id, name, summary, category, difficulty, estimated_hours, formula_breakdown, source_chunk_ids_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insPrereq = db.prepare(
    "INSERT INTO concept_prereqs (concept_id, prereq_id) VALUES (?, ?)"
  );
  const insEx = db.prepare(
    "INSERT INTO exercises (concept_id, title, prompt) VALUES (?, ?, ?)"
  );

  for (const c of SEED_CONCEPTS) {
    const doc = SEED_DOCS[c.docIndex];
    const wc = doc.content.split(/\s+/).filter(Boolean).length;
    const est = estimateConceptHours({
      wordCount: wc,
      difficulty: c.difficulty,
      exerciseCount: c.exercises.length,
      videoMinutes: doc.video_minutes,
    });
    const chunkIds = docChunkIds[c.docIndex] || [];

    insConcept.run(
      c.id,
      c.name,
      c.summary,
      c.category,
      c.difficulty,
      est.hours,
      est.formula,
      JSON.stringify(chunkIds)
    );
    for (const ex of c.exercises) {
      insEx.run(c.id, ex.title, ex.prompt);
    }
  }

  for (const c of SEED_CONCEPTS) {
    for (const pid of c.prerequisites) {
      insPrereq.run(c.id, pid);
    }
  }

  // Seed initial quiz attempt + review for Alex so dashboard shows a past milestone + review due
  db.prepare(
    "INSERT INTO quiz_attempts (user_id, concept_id, score_pct, answers_json) VALUES (?, ?, ?, ?)"
  ).run(l1.lastInsertRowid, "payment-state-machine", 100, "[0,0,0,0,0]");
  const today = new Date().toISOString().slice(0, 10);
  db.prepare(
    "INSERT INTO reviews (user_id, concept_id, ease, interval_days, due_date, last_score) VALUES (?, ?, 2.6, 3, ?, 100)"
  ).run(l1.lastInsertRowid, "payment-state-machine", today);

  // Generate distinct adaptive plans for both learners
  saveUserPlan(l1.lastInsertRowid, "Initial plan (3wk full-time → 3h/wk on-the-job)");
  saveUserPlan(l2.lastInsertRowid, "Initial plan (tight 1wk ramp → 2h/wk on-the-job)");

  // Scan cross-era contradictions & pin 1 resolved warning so learners see Legacy Trap Warnings immediately
  const conflicts = await scanAndRecordConflicts();
  const protoConflict = conflicts.find((c) => c.conflict_type === "protocol_drift");
  if (protoConflict) {
    resolveConflict(protoConflict.id, protoConflict.canonical_truth);
  }
}
