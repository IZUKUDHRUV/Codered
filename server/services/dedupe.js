import { db } from "../db.js";
import { embedText } from "./ai.js";

export function chunkText(text, maxWords = 140) {
  const words = String(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const chunks = [];
  for (let i = 0; i < words.length; i += maxWords) {
    chunks.push(words.slice(i, i + maxWords).join(" "));
  }
  return chunks;
}

export function cosineSimilarity(a, b) {
  if (!a?.length || !b?.length || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (!magA || !magB) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

// R2: chunk + embed; cosine >0.92 duplicate (keep newest), 0.80-0.92 overlap
export async function chunkAndDedupeDocument(documentId, text) {
  const pieces = chunkText(text, 140);
  const existingChunks = db
    .prepare("SELECT id, document_id, embedding_json, duplicate_of FROM chunks WHERE duplicate_of IS NULL")
    .all()
    .map((r) => ({
      id: r.id,
      documentId: r.document_id,
      vec: JSON.parse(r.embedding_json),
    }));

  const insertChunk = db.prepare(`
    INSERT INTO chunks (document_id, chunk_index, content, embedding_json, duplicate_of, overlap_with, similarity_score)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const markOlderDuplicate = db.prepare(
    "UPDATE chunks SET duplicate_of = ?, similarity_score = ? WHERE id = ?"
  );

  for (let idx = 0; idx < pieces.length; idx++) {
    const content = pieces[idx];
    const vec = await embedText(content);

    let bestDup = null;
    let bestOverlap = null;
    let maxSim = 0;

    for (const ex of existingChunks) {
      if (ex.documentId === documentId) continue;
      const sim = cosineSimilarity(vec, ex.vec);
      if (sim > maxSim) maxSim = sim;
      if (sim > 0.92 && (!bestDup || sim > bestDup.sim)) {
        bestDup = { id: ex.id, sim };
      } else if (sim >= 0.8 && sim <= 0.92 && (!bestOverlap || sim > bestOverlap.sim)) {
        bestOverlap = { id: ex.id, sim };
      }
    }

    const info = insertChunk.run(
      documentId,
      idx,
      content,
      JSON.stringify(vec),
      null,
      bestOverlap ? bestOverlap.id : null,
      Number(maxSim.toFixed(3))
    );
    const newChunkId = info.lastInsertRowid;

    // Keep newest canonical: mark older duplicate chunk as duplicate_of newChunkId
    if (bestDup) {
      markOlderDuplicate.run(newChunkId, Number(bestDup.sim.toFixed(3)), bestDup.id);
    }

    existingChunks.push({ id: newChunkId, documentId, vec });
  }
}

export function getDedupReport() {
  const totalRow = db.prepare("SELECT COUNT(*) as cnt FROM chunks").get();
  const dupRow = db.prepare("SELECT COUNT(*) as cnt FROM chunks WHERE duplicate_of IS NOT NULL").get();
  const overlapRow = db.prepare("SELECT COUNT(*) as cnt FROM chunks WHERE overlap_with IS NOT NULL AND duplicate_of IS NULL").get();

  const totalChunks = totalRow.cnt || 0;
  const duplicateChunks = dupRow.cnt || 0;
  const overlappingChunks = overlapRow.cnt || 0;
  const pctRemoved = totalChunks > 0 ? Number(((duplicateChunks / totalChunks) * 100).toFixed(1)) : 0;

  const topOverlaps = db
    .prepare(`
      SELECT
        d1.filename AS source_file,
        d2.filename AS matched_file,
        MAX(c1.similarity_score) AS max_similarity,
        COUNT(*) AS chunk_matches,
        CASE WHEN c1.duplicate_of IS NOT NULL THEN 'duplicate' ELSE 'overlap' END AS match_type
      FROM chunks c1
      JOIN documents d1 ON d1.id = c1.document_id
      JOIN chunks c2 ON c2.id = COALESCE(c1.duplicate_of, c1.overlap_with)
      JOIN documents d2 ON d2.id = c2.document_id
      WHERE c1.duplicate_of IS NOT NULL OR c1.overlap_with IS NOT NULL
      GROUP BY d1.id, d2.id, match_type
      ORDER BY max_similarity DESC, chunk_matches DESC
      LIMIT 12
    `)
    .all();

  const documents = db
    .prepare(`
      SELECT d.*,
        (SELECT COUNT(*) FROM chunks c WHERE c.document_id = d.id) AS total_chunks,
        (SELECT COUNT(*) FROM chunks c WHERE c.document_id = d.id AND c.duplicate_of IS NOT NULL) AS dup_chunks
      FROM documents d
      ORDER BY d.id DESC
    `)
    .all();

  return {
    totalChunks,
    duplicateChunks,
    overlappingChunks,
    keptChunks: totalChunks - duplicateChunks,
    pctRemoved,
    topOverlaps,
    documents,
  };
}
