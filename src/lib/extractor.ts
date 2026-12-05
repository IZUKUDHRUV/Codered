import zlib from "node:zlib";
import JSZip from "jszip";
import type { MaterialType } from "./types";

export interface ExtractedDocument {
  materialType: MaterialType;
  formatExt: string;
  extractedText: string;
  estimatedMinutes: number;
  metadataNote: string;
}

const CODE_EXTENSIONS = new Set([
  "ts",
  "tsx",
  "js",
  "jsx",
  "py",
  "go",
  "java",
  "c",
  "cpp",
  "cc",
  "h",
  "hpp",
  "rs",
  "sql",
  "sh",
  "yaml",
  "yml",
  "json",
  "xml",
  "toml",
  "cs",
]);

export function detectMaterialType(filename: string): {
  materialType: MaterialType;
  formatExt: string;
} {
  const ext = filename.split(".").pop()?.toLowerCase().trim() ?? "txt";
  if (ext === "pdf") return { materialType: "pdf", formatExt: ext };
  if (ext === "docx" || ext === "doc" || ext === "rtf") {
    return { materialType: "word", formatExt: ext };
  }
  if (ext === "pptx" || ext === "ppt" || ext === "key") {
    return { materialType: "presentation", formatExt: ext };
  }
  if (ext === "one" || ext === "mht" || ext === "mhtml" || ext === "html" || ext === "htm") {
    return { materialType: "onenote", formatExt: ext };
  }
  if (ext === "mp4" || ext === "mov" || ext === "webm" || ext === "mkv" || ext === "avi") {
    return { materialType: "video", formatExt: ext };
  }
  if (ext === "vtt" || ext === "srt") {
    return { materialType: "transcript", formatExt: ext };
  }
  if (CODE_EXTENSIONS.has(ext)) {
    return { materialType: "code", formatExt: ext };
  }
  // Heuristic on filename for transcripts vs notes
  const lower = filename.toLowerCase();
  if (lower.includes("transcript") || lower.includes("recording") || lower.includes("captions")) {
    return { materialType: "transcript", formatExt: ext };
  }
  if (lower.includes("onenote") || lower.includes("notebook") || lower.includes("notes")) {
    return { materialType: "onenote", formatExt: ext };
  }
  return { materialType: "word", formatExt: ext };
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#([0-9]+);/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)));
}

function stripXmlTags(xml: string): string {
  return decodeXmlEntities(
    xml
      .replace(/<\/(w:p|a:p|p|div|li|tr|h[1-6]|br)>/gi, "\n")
      .replace(/<[^>]+>/g, " ")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
}

function extractReadableAsciiFromBinary(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const matches = raw.match(/[A-Za-z0-9][A-Za-z0-9 ,.;:!?'"()\-_/\\@#$%&*+=\[\]{}]{12,}/g);
  if (!matches) return "";
  return matches
    .filter((chunk) => /[a-zA-Z]{3,}/.test(chunk))
    .slice(0, 600)
    .join("\n");
}

function extractPdfText(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const chunks: string[] = [];

  // Attempt to decompress FlateDecode streams for modern PDFs
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(raw)) !== null) {
    const streamData = Buffer.from(match[1], "latin1");
    let textSource = match[1];
    try {
      const inflated = zlib.inflateSync(streamData);
      textSource = inflated.toString("latin1");
    } catch {
      // Stream may be uncompressed or use another filter
    }
    const textTokens = textSource.match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g);
    if (textTokens) {
      for (const tok of textTokens) {
        const inner = tok.slice(1, tok.lastIndexOf(")"));
        chunks.push(inner.replace(/\\([()\\])/g, "$1"));
      }
    }
    const tjArray = textSource.match(/\[(.*?)\]\s*TJ/g);
    if (tjArray) {
      for (const arr of tjArray) {
        const strings = arr.match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g);
        if (strings) {
          chunks.push(
            strings.map((s) => s.slice(1, -1).replace(/\\([()\\])/g, "$1")).join("")
          );
        }
      }
    }
  }

  const combined = chunks.join(" ").replace(/\s+/g, " ").trim();
  if (combined.length >= 60) {
    return combined;
  }
  return extractReadableAsciiFromBinary(buffer);
}

function extractTranscriptText(rawText: string): { text: string; minutes: number } {
  const lines = rawText.split(/\r?\n/);
  const cleaned: string[] = [];
  let maxSeconds = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed === "WEBVTT" || /^\d+$/.test(trimmed)) continue;
    const tsMatch = trimmed.match(/(\d{1,2}:)?(\d{2}):(\d{2})[.,]\d{3}/g);
    if (trimmed.includes("-->") && tsMatch && tsMatch.length > 0) {
      const last = tsMatch[tsMatch.length - 1];
      const parts = last.split(/[.,]/)[0].split(":").map(Number);
      const secs =
        parts.length === 3
          ? parts[0] * 3600 + parts[1] * 60 + parts[2]
          : parts[0] * 60 + parts[1];
      if (!Number.isNaN(secs) && secs > maxSeconds) maxSeconds = secs;
      continue;
    }
    cleaned.push(trimmed.replace(/<[^>]+>/g, ""));
  }

  const text = cleaned.join("\n").trim();
  const minutes =
    maxSeconds > 0
      ? Math.max(5, Math.round(maxSeconds / 60))
      : Math.max(5, Math.round(text.split(/\s+/).length / 140));
  return { text, minutes };
}

export async function extractMaterialContent(
  filename: string,
  buffer: Buffer,
  fallbackNotes?: string
): Promise<ExtractedDocument> {
  const { materialType, formatExt } = detectMaterialType(filename);
  let extractedText = "";
  let estimatedMinutes = 15;
  let metadataNote = "";

  try {
    if (materialType === "word" && formatExt === "docx") {
      const zip = await JSZip.loadAsync(buffer);
      const docXml = await zip.file("word/document.xml")?.async("string");
      if (docXml) {
        extractedText = stripXmlTags(docXml);
        metadataNote = "Extracted paragraphs from Word (.docx) XML";
      }
    } else if (materialType === "presentation" && formatExt === "pptx") {
      const zip = await JSZip.loadAsync(buffer);
      const slideNames = Object.keys(zip.files)
        .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
        .sort((a, b) => {
          const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? "0", 10);
          const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? "0", 10);
          return numA - numB;
        });
      const slideTexts: string[] = [];
      for (const slideName of slideNames) {
        const xml = await zip.file(slideName)?.async("string");
        if (xml) {
          const num = slideName.match(/slide(\d+)\.xml/i)?.[1] ?? "?";
          slideTexts.push(`[Slide ${num}]\n${stripXmlTags(xml)}`);
        }
      }
      extractedText = slideTexts.join("\n\n");
      estimatedMinutes = Math.max(10, slideNames.length * 2);
      metadataNote = `Extracted ${slideNames.length} slides from PowerPoint (.pptx)`;
    } else if (materialType === "pdf") {
      extractedText = extractPdfText(buffer);
      metadataNote = "Extracted text streams from PDF document";
    } else if (materialType === "transcript" || formatExt === "vtt" || formatExt === "srt") {
      const raw = buffer.toString("utf8");
      const parsed = extractTranscriptText(raw);
      extractedText = parsed.text;
      estimatedMinutes = parsed.minutes;
      metadataNote = `Parsed timestamped transcript (~${parsed.minutes} min runtime)`;
    } else if (materialType === "onenote") {
      const raw = buffer.toString("utf8");
      if (formatExt === "one") {
        extractedText = extractReadableAsciiFromBinary(buffer);
        metadataNote = "Extracted text blocks from OneNote binary section (.one)";
      } else {
        extractedText = stripXmlTags(raw);
        metadataNote = "Extracted structured text from OneNote / HTML export";
      }
    } else if (materialType === "video") {
      const mb = (buffer.byteLength / (1024 * 1024)).toFixed(2);
      extractedText =
        fallbackNotes?.trim() ||
        `Video training recording: ${filename} (${mb} MB). Pair with a VTT/SRT transcript or chapter notes for deep concept indexing.`;
      estimatedMinutes = Math.max(15, Math.min(90, Math.round(buffer.byteLength / (1024 * 1024 * 1.5)) || 25));
      metadataNote = `Indexed video asset (${mb} MB)`;
    } else {
      extractedText = buffer.toString("utf8").trim();
      metadataNote = `Indexed UTF-8 ${materialType === "code" ? "source program" : "document"}`;
    }
  } catch {
    extractedText = extractReadableAsciiFromBinary(buffer);
    metadataNote = "Used resilient fallback text extraction";
  }

  if (!extractedText.trim() && fallbackNotes?.trim()) {
    extractedText = fallbackNotes.trim();
  } else if (fallbackNotes?.trim() && !extractedText.includes(fallbackNotes.trim())) {
    extractedText = `${fallbackNotes.trim()}\n\n${extractedText}`.trim();
  }

  if (!extractedText.trim()) {
    extractedText = `Training artifact "${filename}" (${formatExt.toUpperCase()}). No embedded plaintext stream detected; attach notes or transcript for full semantic indexing.`;
  }

  const wordCount = extractedText.split(/\s+/).filter(Boolean).length;
  if (materialType !== "presentation" && materialType !== "transcript" && materialType !== "video") {
    const wpm = materialType === "code" ? 90 : 180;
    estimatedMinutes = Math.max(10, Math.min(120, Math.round(wordCount / wpm) + 5));
  }

  return {
    materialType,
    formatExt,
    extractedText,
    estimatedMinutes,
    metadataNote,
  };
}
