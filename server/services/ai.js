import { GoogleGenAI } from "@google/genai";
import {
  CONCEPT_EXTRACTION_PROMPT,
  CONFLICT_DETECTION_PROMPT,
  INCIDENT_GRADE_PROMPT,
  MEDIA_TRANSCRIPT_PROMPT,
  QUIZ_GENERATION_PROMPT,
} from "../prompts.js";

const API_KEY = process.env.GEMINI_API_KEY;
const ai = API_KEY ? new GoogleGenAI({ apiKey: API_KEY }) : null;
const CHAT_MODEL = "gemini-2.5-flash";
const EMBED_MODEL = "text-embedding-004";

export function isLiveAiEnabled() {
  return Boolean(ai);
}

// Deterministic 64-dim bag-of-trigrams/words embedding fallback when no GEMINI_API_KEY
function mockEmbed(text) {
  const vec = new Array(64).fill(0);
  const tokens = String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
  for (const tok of tokens) {
    let h = 2166136261;
    for (let i = 0; i < tok.length; i++) {
      h ^= tok.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = Math.abs(h) % 64;
    vec[idx] += 1;
  }
  const mag = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => Number((v / mag).toFixed(5)));
}

export async function embedText(text) {
  if (!ai) return mockEmbed(text);
  try {
    const res = await ai.models.embedContent({
      model: EMBED_MODEL,
      contents: String(text).slice(0, 8000),
    });
    const values = res?.embeddings?.[0]?.values || res?.embedding?.values;
    if (Array.isArray(values) && values.length > 0) return values;
  } catch (err) {
    console.warn("Gemini embed fallback:", err.message);
  }
  return mockEmbed(text);
}

function stripJsonFences(raw) {
  return String(raw)
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
}

export async function extractConceptsJson(chunks) {
  if (!ai) return mockExtractConcepts(chunks);

  const body = chunks
    .map((c) => `[chunk:${c.id}] (${c.filename})\n${c.content.slice(0, 1200)}`)
    .join("\n\n");

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: CHAT_MODEL,
        contents: `${CONCEPT_EXTRACTION_PROMPT}\n\nCHUNKS:\n${body}`,
        config: { responseMimeType: "application/json" },
      });
      const parsed = JSON.parse(stripJsonFences(response.text));
      if (parsed && Array.isArray(parsed.concepts)) {
        return parsed;
      }
    } catch (err) {
      if (attempt === 1) {
        console.warn("Gemini concept JSON retry failed, using fallback:", err.message);
      }
    }
  }
  return mockExtractConcepts(chunks);
}

export async function generateFiveMcq(concept, contextText = "") {
  if (!ai) return mockFiveMcq(concept);
  try {
    const response = await ai.models.generateContent({
      model: CHAT_MODEL,
      contents: `${QUIZ_GENERATION_PROMPT}\n\nConcept: ${concept.name}\nCategory: ${concept.category}\nSummary: ${concept.summary}\nContext:\n${contextText.slice(0, 2500)}`,
      config: { responseMimeType: "application/json" },
    });
    const parsed = JSON.parse(stripJsonFences(response.text));
    if (parsed && Array.isArray(parsed.questions) && parsed.questions.length === 5) {
      return parsed.questions;
    }
  } catch (err) {
    console.warn("Gemini quiz fallback:", err.message);
  }
  return mockFiveMcq(concept);
}

export async function transcribeMediaBuffer(buffer, mimeType, filename) {
  if (!ai) {
    return `Transcribed technical walkthrough from ${filename}. Covers architecture overview, error handling, retry invariants, and step-by-step operator verification.`;
  }
  try {
    const response = await ai.models.generateContent({
      model: CHAT_MODEL,
      contents: [
        { text: MEDIA_TRANSCRIPT_PROMPT },
        {
          inlineData: {
            mimeType: mimeType || "video/mp4",
            data: buffer.toString("base64"),
          },
        },
      ],
    });
    return response.text || `Media transcript for ${filename}`;
  } catch (err) {
    console.warn("Gemini media transcript fallback:", err.message);
    return `Media artifact ${filename} indexed with fallback summary.`;
  }
}

function mockExtractConcepts(chunks) {
  const byDoc = new Map();
  for (const ch of chunks) {
    const key = ch.filename || `doc-${ch.document_id}`;
    if (!byDoc.has(key)) byDoc.set(key, []);
    byDoc.get(key).push(ch);
  }

  const concepts = [];
  let prevFoundational = null;

  for (const [filename, docChunks] of byDoc.entries()) {
    const joined = docChunks.map((c) => c.content).join(" ");
    const lower = joined.toLowerCase();
    const baseName = filename.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
    const id = baseName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 42);

    let category = "foundational";
    let difficulty = 1.0;
    if (
      lower.includes("idempot") ||
      lower.includes("deadlock") ||
      lower.includes("pci") ||
      lower.includes("outage") ||
      lower.includes("failover") ||
      lower.includes("reconcil") ||
      lower.includes("webhook")
    ) {
      category = "production_critical";
      difficulty = 1.3;
    } else if (lower.includes("shard") || lower.includes("batch") || lower.includes("tune")) {
      category = "advanced";
      difficulty = 1.6;
    } else if (lower.includes("legacy") || lower.includes("deprecated") || lower.includes("soap")) {
      category = "optional";
      difficulty = 1.0;
    }

    if (!prevFoundational && category === "foundational") {
      prevFoundational = id;
    }

    concepts.push({
      id,
      name: baseName,
      summary: joined.slice(0, 240).trim(),
      category,
      difficulty,
      prerequisites: prevFoundational && prevFoundational !== id ? [prevFoundational] : [],
      source_chunk_ids: docChunks.map((c) => c.id),
      exercises: [
        {
          title: `Verify ${baseName}`,
          prompt: `Review the canonical chunks for ${baseName} and trace the primary failure path on a local test payload.`,
        },
      ],
    });
  }

  return { concepts };
}

function mockFiveMcq(concept) {
  return [
    {
      question: `What is the primary operational purpose of "${concept.name}"?`,
      options: [
        concept.summary.slice(0, 110) || "Preserve system correctness and safe payment state transitions.",
        "Disable all audit logging to reduce disk usage.",
        "Bypass authentication checks on internal gateways.",
        "Store raw card numbers in browser localStorage.",
      ],
      correctIndex: 0,
      explanation: `Core specification: ${concept.summary}`,
    },
    {
      question: `How is "${concept.name}" classified in the SkillPath curriculum?`,
      options: [
        concept.category.replace("_", " "),
        "Unverified marketing copy",
        "Client CSS styling rule",
        "Hardware BIOS firmware",
      ],
      correctIndex: 0,
      explanation: `This topic is tagged "${concept.category}" based on production risk and dependencies.`,
    },
    {
      question: `When should a novice engineer verify invariants related to "${concept.name}"?`,
      options: [
        "Before shipping changes to production or handling on-call incidents",
        "Only after an annual financial audit fails",
        "Never; legacy modules ignore runtime errors",
        "Only inside static HTML landing pages",
      ],
      correctIndex: 0,
      explanation: "Validating invariants before deployment prevents cascading production failures.",
    },
    {
      question: `Which practice complements "${concept.name}" during incident triage?`,
      options: [
        "Checking idempotency keys, correlation IDs, and structured logs",
        "Restarting all database primaries simultaneously",
        "Deleting failed webhook queues without replay",
        "Turning off TLS verification",
      ],
      correctIndex: 0,
      explanation: "Correlation IDs and idempotent state checks enable safe root-cause isolation.",
    },
    {
      question: `What happens if you ignore prerequisite foundations before modifying "${concept.name}"?`,
      options: [
        "Higher risk of subtle state mismatches or double-processing bugs",
        "Automatic 2x throughput boost",
        "Zero impact because subsystems share no contracts",
        "Automatic schema migration",
      ],
      correctIndex: 0,
      explanation: "Understanding prerequisite contracts prevents regression across coupled modules.",
    },
  ];
}

export async function detectConflictsWithAi(docsWithText, concepts) {
  if (ai) {
    try {
      const docSummary = docsWithText
        .map((d) => `[FILE: ${d.filename}] ${d.content.slice(0, 900)}`)
        .join("\n\n");
      const conceptIds = concepts.map((c) => `${c.id} (${c.name})`).join(", ");
      const response = await ai.models.generateContent({
        model: CHAT_MODEL,
        contents: `${CONFLICT_DETECTION_PROMPT}\n\nCONCEPTS: ${conceptIds}\n\nDOCUMENTS:\n${docSummary}`,
        config: { responseMimeType: "application/json" },
      });
      const parsed = JSON.parse(stripJsonFences(response.text));
      if (parsed && Array.isArray(parsed.conflicts)) {
        return parsed.conflicts;
      }
    } catch (err) {
      console.warn("Gemini conflict detection fallback:", err.message);
    }
  }
  return mockDetectConflicts(docsWithText, concepts);
}

function mockDetectConflicts(docs, concepts) {
  const conflicts = [];
  const findConcept = (kw) =>
    concepts.find((c) => c.id.includes(kw) || c.name.toLowerCase().includes(kw))?.id ||
    concepts[0]?.id ||
    null;

  // 1. Protocol / Legacy Deprecation Drift (e.g., SOAP XML vs REST/JSON v3)
  const soapDoc = docs.find((d) => /soap|xml|deprecated/i.test(d.content));
  const restDoc = docs.find((d) => /rest\/json|api ingress|idempotency-key/i.test(d.content) && d.filename !== soapDoc?.filename);
  if (soapDoc && restDoc && soapDoc.filename !== restDoc.filename) {
    conflicts.push({
      concept_id: findConcept("soap") || findConcept("state-machine"),
      doc_a_name: soapDoc.filename,
      doc_b_name: restDoc.filename,
      claim_a: "Legacy SOAP XML batch adapter documented as clearing integration path.",
      claim_b: "Active merchants use REST/JSON v3 through API Ingress Validator and Ledger State Machine.",
      conflict_type: "protocol_drift",
      severity: "high",
      suggested_truth: "Never onboard merchants onto the deprecated 2009 SOAP XML endpoint; route all traffic through REST/JSON v3.",
    });
  }

  // 2. Numeric / Timeout / TTL Mismatch across docs sharing a topic keyword
  const numericRegex = /\b(\d+)\s*(s|sec|seconds|ms|h|hr|hours|days|d)\b/gi;
  const topicKeywords = ["webhook", "replay", "idempotency", "ttl", "timeout", "retry", "timestamp"];
  for (const kw of topicKeywords) {
    const matchingDocs = docs.filter((d) => d.content.toLowerCase().includes(kw));
    if (matchingDocs.length < 2) continue;

    const extractedNums = matchingDocs
      .map((d) => {
        const matches = Array.from(d.content.matchAll(numericRegex));
        return { doc: d, nums: matches.map((m) => `${m[1]}${m[2].toLowerCase()}`) };
      })
      .filter((x) => x.nums.length > 0);

    if (extractedNums.length >= 2) {
      const a = extractedNums[0];
      const b = extractedNums.find((x) => x.nums[0] !== a.nums[0] && x.doc.filename !== a.doc.filename);
      if (b) {
        conflicts.push({
          concept_id: findConcept(kw === "webhook" || kw === "replay" ? "webhook" : "idempotency"),
          doc_a_name: a.doc.filename,
          doc_b_name: b.doc.filename,
          claim_a: `Specifies ${a.nums[0]} window for ${kw} validation.`,
          claim_b: `Specifies ${b.nums[0]} window for ${kw} validation.`,
          conflict_type: "numeric_mismatch",
          severity: "high",
          suggested_truth: `Enforce ${b.nums[0]} as the canonical ${kw} threshold from ${b.doc.filename}.`,
        });
        break;
      }
    }
  }

  // 3. Rule contradiction ("never skip" / "must" vs "bypass" / "skip")
  const bypassDoc = docs.find((d) => /\b(skip|bypass|disable|optional)\b/i.test(d.content) && /idempot|lock|tls|token/i.test(d.content));
  const strictDoc = docs.find((d) => /\b(must|never|strict)\b/i.test(d.content) && /idempot|lock|tls|token/i.test(d.content) && d.filename !== bypassDoc?.filename);
  if (bypassDoc && strictDoc) {
    conflicts.push({
      concept_id: findConcept("idempotency"),
      doc_a_name: bypassDoc.filename,
      doc_b_name: strictDoc.filename,
      claim_a: "Mentions skipping or relaxing lock/validation checks under legacy flows.",
      claim_b: "Requires strict enforcement (MUST supply key / never skip checks).",
      conflict_type: "security_contradiction",
      severity: "medium",
      suggested_truth: `Follow ${strictDoc.filename}: always enforce strict checks and never bypass locks in production.`,
    });
  }

  return conflicts;
}

export async function gradeIncidentDiagnosis(scenario, diagnosisText, selectedOptionIdx) {
  const isRightAction = Number(selectedOptionIdx) === Number(scenario.correctActionIndex);
  if (ai) {
    try {
      const response = await ai.models.generateContent({
        model: CHAT_MODEL,
        contents: `${INCIDENT_GRADE_PROMPT}\n\nSCENARIO: ${scenario.title}\nEXPECTED ROOT CAUSE: ${scenario.expectedKeywords.join(", ")}\nENGINEER SELECTED ACTION CORRECT: ${isRightAction}\nENGINEER DIAGNOSIS: ${diagnosisText}`,
        config: { responseMimeType: "application/json" },
      });
      const parsed = JSON.parse(stripJsonFences(response.text));
      if (parsed && typeof parsed.score_pct === "number") {
        return parsed;
      }
    } catch (err) {
      console.warn("Gemini incident grading fallback:", err.message);
    }
  }

  const lower = String(diagnosisText || "").toLowerCase();
  const hits = scenario.expectedKeywords.filter((kw) => lower.includes(kw.toLowerCase()));
  const textScore = Math.min(50, Math.round((hits.length / Math.max(1, scenario.expectedKeywords.length)) * 50));
  const actionScore = isRightAction ? 50 : 0;
  const scorePct = Math.min(100, textScore + actionScore);

  return {
    score_pct: scorePct,
    feedback:
      scorePct >= 75
        ? `Strong incident triage (${scorePct}%). You pinpointed ${hits.join(", ") || "the core invariant"} and chose the safe production mitigation.`
        : `Partial triage (${scorePct}%). Ensure your root-cause note calls out ${scenario.expectedKeywords.join(", ")} and selects the canonical mitigation rather than legacy shortcuts.`,
    missed_invariants: scenario.expectedKeywords.filter((kw) => !lower.includes(kw.toLowerCase())),
  };
}
