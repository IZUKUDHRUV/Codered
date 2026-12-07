import { db } from "../db.js";
import { extractConceptsJson } from "./ai.js";
import { estimateConceptHours } from "./estimate.js";

const VALID_CATEGORIES = new Set(["foundational", "production_critical", "advanced", "optional"]);

function breakPrerequisiteCycles(concepts) {
  const byId = new Map(concepts.map((c) => [c.id, c]));
  const state = new Map();

  function dfs(id) {
    state.set(id, 1);
    const node = byId.get(id);
    if (node) {
      const kept = [];
      for (const pid of node.prerequisites || []) {
        if (!byId.has(pid) || pid === id) continue;
        if (state.get(pid) === 1) continue;
        kept.push(pid);
        if (!state.get(pid)) dfs(pid);
      }
      node.prerequisites = kept;
    }
    state.set(id, 2);
  }

  for (const c of concepts) {
    if (!state.get(c.id)) dfs(c.id);
  }
  return concepts;
}

function mergeDuplicateConcepts(rawConcepts) {
  const merged = new Map();
  for (const c of rawConcepts) {
    const normName = String(c.name || c.id).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const existing = Array.from(merged.values()).find(
      (m) => m.id === c.id || m.normName === normName
    );
    if (existing) {
      existing.source_chunk_ids = Array.from(
        new Set([...existing.source_chunk_ids, ...(c.source_chunk_ids || [])])
      );
      existing.prerequisites = Array.from(
        new Set([...existing.prerequisites, ...(c.prerequisites || [])])
      );
      existing.exercises = [...existing.exercises, ...(c.exercises || [])].slice(0, 3);
    } else {
      merged.set(c.id, {
        id: String(c.id).toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
        name: String(c.name || c.id),
        normName,
        summary: String(c.summary || ""),
        category: VALID_CATEGORIES.has(c.category) ? c.category : "foundational",
        difficulty: [1.0, 1.3, 1.6].includes(Number(c.difficulty)) ? Number(c.difficulty) : 1.0,
        prerequisites: Array.isArray(c.prerequisites) ? c.prerequisites.map(String) : [],
        source_chunk_ids: Array.isArray(c.source_chunk_ids) ? c.source_chunk_ids.map(Number) : [],
        exercises: Array.isArray(c.exercises) ? c.exercises : [],
      });
    }
  }
  return breakPrerequisiteCycles(Array.from(merged.values()));
}

export async function rebuildConceptsFromCanonicalChunks(targetDocumentIds = null) {
  const canonicalChunks = db
    .prepare(`
      SELECT c.id, c.document_id, c.content, d.filename, d.video_minutes
      FROM chunks c
      JOIN documents d ON d.id = c.document_id
      WHERE c.duplicate_of IS NULL
      ORDER BY c.id ASC
    `)
    .all();

  if (canonicalChunks.length === 0) return getAllConcepts();

  const existingConcepts = db.prepare("SELECT id, source_chunk_ids_json FROM concepts").all();
  const coveredChunkIds = new Set();
  for (const row of existingConcepts) {
    for (const cid of JSON.parse(row.source_chunk_ids_json || "[]")) {
      coveredChunkIds.add(cid);
    }
  }

  let chunksToExtract = canonicalChunks;
  if (existingConcepts.length > 0) {
    const idSet = Array.isArray(targetDocumentIds) ? new Set(targetDocumentIds) : null;
    chunksToExtract = canonicalChunks.filter(
      (ch) => !coveredChunkIds.has(ch.id) && (!idSet || idSet.has(ch.document_id))
    );
    if (chunksToExtract.length === 0) {
      return getAllConcepts();
    }
  }

  const extracted = await extractConceptsJson(chunksToExtract);
  const cleanConcepts = mergeDuplicateConcepts(extracted.concepts || []);
  const chunkMap = new Map(canonicalChunks.map((c) => [c.id, c]));

  const tx = db.transaction(() => {
    const upsertConcept = db.prepare(`
      INSERT INTO concepts (id, name, summary, category, difficulty, estimated_hours, formula_breakdown, source_chunk_ids_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        summary = excluded.summary,
        category = excluded.category,
        difficulty = excluded.difficulty,
        estimated_hours = excluded.estimated_hours,
        formula_breakdown = excluded.formula_breakdown,
        source_chunk_ids_json = excluded.source_chunk_ids_json
    `);
    const insPrereq = db.prepare(
      "INSERT OR IGNORE INTO concept_prereqs (concept_id, prereq_id) VALUES (?, ?)"
    );
    const delEx = db.prepare("DELETE FROM exercises WHERE concept_id = ?");
    const insEx = db.prepare(
      "INSERT INTO exercises (concept_id, title, prompt) VALUES (?, ?, ?)"
    );

    const existingIds = new Set(existingConcepts.map((e) => e.id));
    for (const c of cleanConcepts) {
      existingIds.add(c.id);
    }

    for (const c of cleanConcepts) {
      const linkedChunks = c.source_chunk_ids.map((id) => chunkMap.get(id)).filter(Boolean);
      const wordCount =
        linkedChunks.reduce((sum, ch) => sum + ch.content.split(/\s+/).filter(Boolean).length, 0) ||
        250;
      const seenDocIds = new Set();
      let videoMinutes = 0;
      for (const ch of linkedChunks) {
        if (!seenDocIds.has(ch.document_id)) {
          seenDocIds.add(ch.document_id);
          videoMinutes += ch.video_minutes || 0;
        }
      }
      const exCount = Math.max(1, c.exercises.length);
      const est = estimateConceptHours({
        wordCount,
        difficulty: c.difficulty,
        exerciseCount: exCount,
        videoMinutes,
      });

      upsertConcept.run(
        c.id,
        c.name,
        c.summary,
        c.category,
        c.difficulty,
        est.hours,
        est.formula,
        JSON.stringify(c.source_chunk_ids)
      );

      delEx.run(c.id);
      for (const ex of c.exercises) {
        insEx.run(c.id, String(ex.title || "Practice Lab"), String(ex.prompt || ""));
      }
    }

    for (const c of cleanConcepts) {
      for (const pid of c.prerequisites) {
        if (existingIds.has(pid) && pid !== c.id) {
          insPrereq.run(c.id, pid);
        }
      }
    }
  });

  tx();
  return getAllConcepts();
}

export function getAllConcepts() {
  const concepts = db.prepare("SELECT * FROM concepts").all();
  const prereqs = db.prepare("SELECT * FROM concept_prereqs").all();
  const exercises = db.prepare("SELECT * FROM exercises").all();

  const sourceFilesStmt = db.prepare(`
    SELECT DISTINCT d.filename, d.doc_type
    FROM chunks c
    JOIN documents d ON d.id = c.document_id
    WHERE c.id IN (SELECT value FROM json_each(?))
  `);

  return concepts.map((c) => ({
    ...c,
    source_chunk_ids: JSON.parse(c.source_chunk_ids_json || "[]"),
    prerequisites: prereqs.filter((p) => p.concept_id === c.id).map((p) => p.prereq_id),
    exercises: exercises.filter((e) => e.concept_id === c.id),
    sources: sourceFilesStmt.all(c.source_chunk_ids_json || "[]"),
  }));
}
