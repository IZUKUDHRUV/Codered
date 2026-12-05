import fs from "node:fs";
import path from "node:path";
import mammoth from "mammoth";
import officeParser from "officeparser";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { db } from "../db.js";
import { transcribeMediaBuffer } from "./ai.js";

const CODE_EXTS = new Set([
  "js", "jsx", "ts", "tsx", "py", "java", "c", "cpp", "h", "go", "rs", "sql", "sh", "json", "yaml", "yml",
]);

function stripHtml(html) {
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|br)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseSrtOrVtt(raw) {
  const lines = String(raw).split(/\r?\n/);
  const kept = [];
  let maxSeconds = 0;
  for (const line of lines) {
    const t = line.trim();
    if (!t || t === "WEBVTT" || /^\d+$/.test(t)) continue;
    const matches = t.match(/(\d{1,2}:)?(\d{2}):(\d{2})[.,]\d{3}/g);
    if (t.includes("-->") && matches?.length) {
      const parts = matches[matches.length - 1].split(/[.,]/)[0].split(":").map(Number);
      const sec = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
      if (!Number.isNaN(sec) && sec > maxSeconds) maxSeconds = sec;
      continue;
    }
    kept.push(t.replace(/<[^>]+>/g, ""));
  }
  const text = kept.join("\n").trim();
  const minutes = maxSeconds > 0 ? Math.max(2, Math.round(maxSeconds / 60)) : Math.max(3, Math.round(text.split(/\s+/).length / 130));
  return { text, minutes };
}

export async function extractFileText(file) {
  const ext = path.extname(file.originalname).replace(".", "").toLowerCase();
  const buf = fs.readFileSync(file.path);
  let docType = "document";
  let text = "";
  let videoMinutes = 0;

  if (ext === "pdf") {
    docType = file.originalname.toLowerCase().includes("onenote") ? "onenote" : "pdf";
    const parsed = await pdfParse(buf);
    text = parsed?.text?.trim() || "";
  } else if (ext === "docx" || ext === "doc") {
    docType = file.originalname.toLowerCase().includes("onenote") ? "onenote" : "docx";
    const result = await mammoth.extractRawText({ buffer: buf });
    text = result?.value?.trim() || "";
  } else if (ext === "pptx" || ext === "ppt") {
    docType = "pptx";
    text = await officeParser.parseOfficeAsync(file.path);
  } else if (ext === "html" || ext === "htm" || ext === "mht" || ext === "one") {
    docType = "onenote";
    text = stripHtml(buf.toString("utf8"));
  } else if (ext === "srt" || ext === "vtt") {
    docType = "transcript";
    const parsed = parseSrtOrVtt(buf.toString("utf8"));
    text = parsed.text;
    videoMinutes = parsed.minutes;
  } else if (["mp4", "webm", "mov", "mp3", "wav", "m4a"].includes(ext)) {
    docType = "video";
    videoMinutes = Math.max(5, Math.round(buf.byteLength / (1024 * 1024)) || 12);
    text = await transcribeMediaBuffer(buf, file.mimetype, file.originalname);
  } else if (CODE_EXTS.has(ext)) {
    docType = "code";
    text = `Sample program (${file.originalname}):\n${buf.toString("utf8")}`;
  } else {
    docType = file.originalname.toLowerCase().includes("transcript") ? "transcript" : "text";
    text = buf.toString("utf8").trim();
  }

  return { docType, text: text.trim(), videoMinutes };
}

export async function ingestUploadedFiles(files) {
  const results = [];
  for (const file of files) {
    try {
      const { docType, text, videoMinutes } = await extractFileText(file);
      if (!text) {
        const info = db
          .prepare("INSERT INTO documents (title, filename, doc_type, word_count, video_minutes, status, error_message) VALUES (?, ?, ?, 0, ?, 'error', ?)")
          .run(file.originalname, file.originalname, docType, videoMinutes, "No extractable text found");
        results.push({ id: info.lastInsertRowid, filename: file.originalname, docType, status: "error", error: "No extractable text found" });
        continue;
      }

      const wordCount = text.split(/\s+/).filter(Boolean).length;
      const title = file.originalname.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ");
      const info = db
        .prepare("INSERT INTO documents (title, filename, doc_type, word_count, video_minutes, status) VALUES (?, ?, ?, ?, ?, 'processed')")
        .run(title, file.originalname, docType, wordCount, videoMinutes);

      results.push({
        id: info.lastInsertRowid,
        title,
        filename: file.originalname,
        docType,
        wordCount,
        videoMinutes,
        text,
        status: "processed",
      });
    } catch (err) {
      const info = db
        .prepare("INSERT INTO documents (title, filename, doc_type, word_count, video_minutes, status, error_message) VALUES (?, ?, 'unknown', 0, 0, 'error', ?)")
        .run(file.originalname, file.originalname, err.message);
      results.push({ id: info.lastInsertRowid, filename: file.originalname, status: "error", error: err.message });
    }
  }
  return results;
}
