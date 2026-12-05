import { GoogleGenAI } from "@google/genai";
import {
  CONCEPT_EXTRACTION_PROMPT,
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
