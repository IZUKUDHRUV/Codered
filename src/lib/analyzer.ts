import crypto from "node:crypto";
import type {
  CriticalityTier,
  MaterialType,
  OverlapType,
  QuizQuestion,
  TrainingMaterial,
} from "./types";

const STOP_WORDS = new Set([
  "the", "and", "for", "that", "with", "this", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "what", "all", "can", "will", "one",
  "about", "which", "when", "make", "like", "time", "just", "know", "take",
  "into", "year", "your", "some", "could", "them", "see", "other", "than",
  "then", "now", "look", "only", "come", "its", "over", "think", "also",
  "back", "after", "use", "two", "how", "our", "work", "first", "well",
  "way", "even", "new", "want", "because", "any", "these", "give", "day",
  "most", "should", "using", "used", "each", "must", "where", "while",
  "slide", "page", "note", "notes", "document", "section", "system",
]);

const SUBSYSTEM_RULES: Array<{ subsystem: string; keywords: string[] }> = [
  {
    subsystem: "Ingestion Pipeline",
    keywords: [
      "ring buffer", "ingestion", "kafka", "backpressure", "batch", "watermark",
      "telemetry stream", "collector", "partition", "flush", "frame",
    ],
  },
  {
    subsystem: "Consensus & State Store",
    keywords: [
      "raft", "quorum", "wal", "write-ahead", "checkpoint", "snapshot",
      "replication", "leader", "consensus", "rocksdb", "epoch", "split-brain",
    ],
  },
  {
    subsystem: "Telemetry Protocol",
    keywords: [
      "protobuf", "wire format", "packet", "crc32", "binary", "handshake",
      "schema", "versioning", "codec", "header", "endian", "serialization",
    ],
  },
  {
    subsystem: "Auth & Zero-Trust",
    keywords: [
      "mtls", "certificate", "rotation", "hmac", "token", "rbac", "vault",
      "secret", "audit", "zero-trust", "tls", "identity",
    ],
  },
  {
    subsystem: "Deployment & Incident Runbooks",
    keywords: [
      "rollback", "canary", "incident", "sev-1", "sev1", "pager", "runbook",
      "oom", "deadlock", "circuit breaker", "failover", "postmortem", "alert",
    ],
  },
  {
    subsystem: "Legacy Mainframe Bridge",
    keywords: [
      "cobol", "ebcdic", "spool", "mainframe", "legacy", "adapter", "v1",
      "deprecated", "bridge", "1999", "2004", "2008", "soap", "corba",
    ],
  },
];

const CRITICAL_SIGNALS = [
  "production", "outage", "sev-1", "sev1", "incident", "data loss", "corruption",
  "failover", "rollback", "deadlock", "backpressure", "mtls", "security",
  "quorum", "split-brain", "memory leak", "oom", "sla", "p99", "critical",
  "invariant", "idempotent", "crash", "recovery",
];

const FOUNDATIONAL_SIGNALS = [
  "architecture", "overview", "fundamentals", "lifecycle", "getting started",
  "onboarding", "core", "topology", "data flow", "wire format", "protocol",
  "quickstart", "bootstrap", "primer",
];

export function computeContentHash(text: string): string {
  const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_\-\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

export function extractKeyConcepts(text: string, limit = 8): string[] {
  const tokens = tokenize(text);
  const freq = new Map<string, number>();

  // Unigrams + bigrams
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    freq.set(t, (freq.get(t) ?? 0) + 1);
    if (i < tokens.length - 1) {
      const bi = `${t} ${tokens[i + 1]}`;
      freq.set(bi, (freq.get(bi) ?? 0) + 1.6);
    }
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .filter(([term]) => term.length >= 4)
    .slice(0, limit)
    .map(([term]) => term);
}

export function inferSubsystem(text: string, hint?: string): string {
  if (hint && hint !== "Auto-Detect") return hint;
  const lower = text.toLowerCase();
  let best = "Core Platform";
  let bestScore = 0;
  for (const rule of SUBSYSTEM_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) score += kw.includes(" ") ? 2 : 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = rule.subsystem;
    }
  }
  return best;
}

export function scoreCriticality(
  text: string,
  eraYear: number,
  subsystem: string
): { score: number; tier: CriticalityTier } {
  const lower = text.toLowerCase();
  let critHits = 0;
  for (const sig of CRITICAL_SIGNALS) {
    if (lower.includes(sig)) critHits += 1;
  }
  let foundHits = 0;
  for (const sig of FOUNDATIONAL_SIGNALS) {
    if (lower.includes(sig)) foundHits += 1;
  }

  const isLegacy =
    subsystem === "Legacy Mainframe Bridge" ||
    eraYear < 2012 ||
    lower.includes("deprecated") ||
    lower.includes("end of life") ||
    lower.includes("superseded");

  if (isLegacy && critHits < 3) {
    return { score: Math.max(25, 45 - (2015 - Math.min(2015, eraYear))), tier: "legacy_reference" };
  }

  const rawScore = Math.min(
    99,
    40 + critHits * 11 + foundHits * 6 + (eraYear >= 2020 ? 10 : 0)
  );

  if (critHits >= 3 || rawScore >= 82) {
    return { score: Math.max(82, rawScore), tier: "production_critical" };
  }
  if (foundHits >= 2 || rawScore >= 68) {
    return { score: Math.max(68, rawScore), tier: "foundational" };
  }
  if (
    lower.includes("runbook") ||
    lower.includes("deploy") ||
    lower.includes("monitoring") ||
    lower.includes("alert")
  ) {
    return { score: Math.max(58, rawScore), tier: "operational" };
  }
  return { score: Math.max(50, rawScore), tier: "core_architecture" };
}

export function buildSummary(title: string, text: string, subsystem: string): string {
  const sentences = text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 35 && s.length < 240);

  if (sentences.length >= 2) {
    return `${sentences[0]} ${sentences[1]}`.slice(0, 320);
  }
  if (sentences.length === 1) {
    return sentences[0].slice(0, 280);
  }
  const concepts = extractKeyConcepts(text, 4).join(", ");
  return `Structured ${subsystem} material derived from "${title}", focusing on ${concepts || "system internals and operational safeguards"}.`;
}

export function generateQuizForText(
  topicTitle: string,
  subsystem: string,
  concepts: string[],
  productionImpact: string
): QuizQuestion[] {
  const primary = concepts[0] ?? subsystem.toLowerCase();
  const secondary = concepts[1] ?? "fail-safe invariants";
  return [
    {
      id: `q-${crypto.randomUUID().slice(0, 8)}`,
      question: `Why is "${topicTitle}" prioritized during onboarding for the ${subsystem} subsystem?`,
      options: [
        productionImpact,
        "It is strictly an optional historical archive with no runtime impact.",
        "It only applies to UI styling and local developer mockups.",
        "It disables telemetry buffering to save disk space in production.",
      ],
      correctIndex: 0,
      explanation: `Understanding ${topicTitle} directly protects production reliability: ${productionImpact}`,
    },
    {
      id: `q-${crypto.randomUUID().slice(0, 8)}`,
      question: `Which pair of core mechanisms is most central to ${topicTitle}?`,
      options: [
        `${primary} and ${secondary}`,
        "Manual FTP file swaps and unindexed CSV polling",
        "Client-side localStorage caching without checksums",
        "Synchronous single-threaded sleep loops in the ingress gateway",
      ],
      correctIndex: 0,
      explanation: `Extracted system documentation highlights "${primary}" and "${secondary}" as foundational primitives in ${subsystem}.`,
    },
  ];
}

function buildShingles(tokens: string[], size = 4): Set<string> {
  const set = new Set<string>();
  if (tokens.length < size) {
    set.add(tokens.join(" "));
    return set;
  }
  for (let i = 0; i <= tokens.length - size; i++) {
    set.add(tokens.slice(i, i + size).join(" "));
  }
  return set;
}

export function computeMaterialSimilarity(
  aText: string,
  aConcepts: string[],
  bText: string,
  bConcepts: string[]
): { similarity: number; sharedConcepts: string[] } {
  const tokensA = tokenize(aText);
  const tokensB = tokenize(bText);
  if (tokensA.length === 0 || tokensB.length === 0) {
    return { similarity: 0, sharedConcepts: [] };
  }

  // Cosine similarity over term frequency
  const freqA = new Map<string, number>();
  const freqB = new Map<string, number>();
  for (const t of tokensA) freqA.set(t, (freqA.get(t) ?? 0) + 1);
  for (const t of tokensB) freqB.set(t, (freqB.get(t) ?? 0) + 1);

  let dot = 0;
  let magA = 0;
  let magB = 0;
  let sharedUniqueTerms = 0;
  for (const [term, valA] of freqA) {
    magA += valA * valA;
    const valB = freqB.get(term);
    if (valB) {
      dot += valA * valB;
      sharedUniqueTerms += 1;
    }
  }
  for (const valB of freqB.values()) magB += valB * valB;

  const cosine = magA > 0 && magB > 0 ? dot / (Math.sqrt(magA) * Math.sqrt(magB)) : 0;
  const minUnique = Math.min(freqA.size, freqB.size);
  const containment = minUnique > 0 ? sharedUniqueTerms / minUnique : 0;

  // Shingle Jaccard similarity
  const shA = buildShingles(tokensA, 3);
  const shB = buildShingles(tokensB, 3);
  let shInter = 0;
  for (const s of shA) if (shB.has(s)) shInter += 1;
  const shUnion = shA.size + shB.size - shInter;
  const jaccard = shUnion > 0 ? shInter / shUnion : 0;

  // Concept overlap (exact or shared concept words)
  const setB = new Set(bConcepts.map((c) => c.toLowerCase()));
  const sharedConcepts = aConcepts.filter(
    (c) =>
      setB.has(c.toLowerCase()) ||
      bConcepts.some((bc) =>
        bc.toLowerCase().includes(c.toLowerCase()) ||
        c.toLowerCase().includes(bc.toLowerCase())
      )
  );
  const conceptRatio =
    Math.min(aConcepts.length, bConcepts.length) > 0
      ? sharedConcepts.length / Math.min(aConcepts.length, bConcepts.length)
      : 0;

  const semanticScore = Math.max(cosine, containment * 0.85);
  const combined = Math.min(
    1,
    semanticScore * 0.6 + jaccard * 0.2 + conceptRatio * 0.2
  );
  return {
    similarity: Math.round(combined * 100) / 100,
    sharedConcepts,
  };
}

export interface DuplicateCandidate {
  existingMaterialId: string;
  similarityScore: number;
  overlapType: OverlapType;
  sharedConcepts: string[];
  aiRecommendation: string;
  clusterTitle: string;
}

export function detectDuplicatesForMaterial(
  candidate: {
    id: string;
    title: string;
    materialType: MaterialType;
    eraYear: number;
    contentHash: string;
    extractedText: string;
    keyConcepts: string[];
    subsystem: string;
  },
  existingMaterials: TrainingMaterial[]
): DuplicateCandidate[] {
  const matches: DuplicateCandidate[] = [];

  for (const existing of existingMaterials) {
    if (existing.id === candidate.id || existing.isArchived) continue;

    if (existing.contentHash === candidate.contentHash) {
      matches.push({
        existingMaterialId: existing.id,
        similarityScore: 1.0,
        overlapType: "exact_duplicate",
        sharedConcepts: candidate.keyConcepts.slice(0, 5),
        aiRecommendation: `Exact byte-level content match with "${existing.title}". Archive the duplicate upload and retain the canonical record.`,
        clusterTitle: `Exact Duplicate: ${candidate.title}`,
      });
      continue;
    }

    const { similarity, sharedConcepts } = computeMaterialSimilarity(
      candidate.extractedText,
      candidate.keyConcepts,
      existing.extractedText,
      existing.keyConcepts
    );

    if (similarity >= 0.42 || (sharedConcepts.length >= 3 && similarity >= 0.3)) {
      const isPairVideoTranscript =
        (candidate.materialType === "video" && existing.materialType === "transcript") ||
        (candidate.materialType === "transcript" && existing.materialType === "video");

      const isCodeSupplement =
        (candidate.materialType === "code" && existing.materialType !== "code") ||
        (existing.materialType === "code" && candidate.materialType !== "code");

      let overlapType: OverlapType = "near_duplicate";
      let aiRecommendation = "";

      if (isPairVideoTranscript || isCodeSupplement) {
        overlapType = "cross_format_overlap";
        aiRecommendation = `Complementary cross-format pair (${existing.materialType.toUpperCase()} + ${candidate.materialType.toUpperCase()}). Link as supplement rather than deleting so learners can study by reading, watching, or running sample code.`;
      } else if (Math.abs(existing.eraYear - candidate.eraYear) >= 3) {
        overlapType = "superseded_version";
        const newer = candidate.eraYear >= existing.eraYear ? candidate : existing;
        const older = candidate.eraYear >= existing.eraYear ? existing : candidate;
        aiRecommendation = `"${newer.title}" (${newer.eraYear}) supersedes "${older.title}" (${older.eraYear}) across ${Math.round(similarity * 100)}% of concepts. Keep the ${newer.eraYear} version canonical and mark ${older.eraYear} as Legacy Reference.`;
      } else if (candidate.materialType !== existing.materialType) {
        overlapType = "cross_format_overlap";
        aiRecommendation = `High conceptual overlap (${Math.round(similarity * 100)}%) across ${existing.materialType.toUpperCase()} and ${candidate.materialType.toUpperCase()}. Merge into a single canonical topic or link one as a quick-reference supplement.`;
      } else {
        overlapType = "near_duplicate";
        aiRecommendation = `${Math.round(similarity * 100)}% textual & semantic overlap with "${existing.title}". Recommend merging canonical knowledge and archiving redundant copy to save learner onboarding hours.`;
      }

      matches.push({
        existingMaterialId: existing.id,
        similarityScore: Math.max(similarity, 0.45),
        overlapType,
        sharedConcepts:
          sharedConcepts.length > 0
            ? sharedConcepts
            : candidate.keyConcepts.slice(0, 3),
        aiRecommendation,
        clusterTitle: `${candidate.subsystem}: ${existing.title} ↔ ${candidate.title}`,
      });
    }
  }

  return matches.sort((a, b) => b.similarityScore - a.similarityScore);
}
