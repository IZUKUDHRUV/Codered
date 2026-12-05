import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import { Navbar } from "../../components/Navbar";
import { SeasonalHeader } from "../../components/SeasonalHeader";

export function UploadPage() {
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);
  const [documents, setDocuments] = useState([]);
  const [error, setError] = useState("");

  async function loadDocs() {
    try {
      const rep = await apiRequest("/trainer/dedup-report");
      setDocuments(rep.documents || []);
    } catch {
      // ignore initial error
    }
  }

  useEffect(() => {
    loadDocs();
  }, []);

  async function handleUpload(e) {
    e.preventDefault();
    if (files.length === 0) return;
    setError("");
    setUploading(true);
    try {
      const form = new FormData();
      files.forEach((f) => form.append("files", f));
      const res = await apiRequest("/trainer/upload", {
        method: "POST",
        body: form,
      });
      setUploadResult(res);
      setFiles([]);
      await loadDocs();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 space-y-6">
        <SeasonalHeader
          title="Ingest Training Materials"
          subtitle="Drop scattered PDFs, Word specs, PowerPoint decks, OneNote exports, videos, transcripts, or sample code to extract concepts and remove duplicates."
        />

        {error && (
          <div role="alert" className="px-5 py-3.5 text-sm rounded-3xl tag-warm">
            {error}
          </div>
        )}

        <form onSubmit={handleUpload} className="trail-card p-6 sm:p-8 space-y-5">
          <label
            htmlFor="multi-drop"
            className="flex flex-col items-center justify-center rounded-3xl border-2 border-dashed p-10 text-center cursor-pointer transition"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
          >
            <span className="font-serif-display text-lg font-semibold">
              Select or drop training files
            </span>
            <span className="text-sm mt-1.5" style={{ color: "var(--muted)" }}>
              PDF, DOCX, PPTX, OneNote (.html/.pdf/.docx), Video/Audio (.mp4/.mp3), Transcript (.srt/.vtt), Sample Code (.js/.py/.java)
            </span>
            <input
              id="multi-drop"
              type="file"
              multiple
              aria-label="Upload training materials"
              accept=".pdf,.doc,.docx,.ppt,.pptx,.html,.htm,.one,.srt,.vtt,.mp4,.webm,.mov,.mp3,.wav,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.go,.sql,.txt,.md"
              onChange={(e) => setFiles(Array.from(e.target.files || []))}
              className="sr-only"
            />
          </label>

          {files.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {files.map((f, i) => (
                <span key={i} className="px-3.5 py-1.5 text-xs font-medium tag-sage">
                  {f.name} ({Math.max(1, Math.round(f.size / 1024))} KB)
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-4 flex-wrap">
            <span className="text-xs" style={{ color: "var(--muted)" }}>
              Pipeline: R1 Extract → R2 Chunk & Embed Dedupe → R3 Concept Synthesis → R4 Duration Estimate
            </span>
            <button
              type="submit"
              disabled={uploading || files.length === 0}
              className="px-6 py-2.5 text-sm btn-primary cursor-pointer disabled:opacity-50"
            >
              {uploading ? "Analyzing materials..." : "Upload & Analyze"}
            </button>
          </div>
        </form>

        {uploadResult && (
          <section aria-label="Latest upload status" className="trail-card p-6 space-y-3">
            <h2 className="text-lg font-semibold">Per-File Ingestion Status</h2>
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              Extracted {uploadResult.conceptsCount} canonical concepts ·{" "}
              {uploadResult.dedupReport?.pctRemoved}% duplicate chunks removed.
            </p>
            <div className="space-y-2">
              {uploadResult.files.map((f) => (
                <div
                  key={f.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-2xl border"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                >
                  <div>
                    <span className="text-sm font-semibold">{f.filename}</span>
                    <span className="ml-2 px-2.5 py-0.5 text-xs tag-sage">{f.docType}</span>
                  </div>
                  <span
                    className={`px-3 py-1 text-xs font-semibold ${
                      f.status === "processed" ? "tag-sage" : "tag-warm"
                    }`}
                  >
                    {f.status === "processed"
                      ? `Processed (${f.wordCount} words)`
                      : `Error: ${f.error}`}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section aria-label="Ingested documents library" className="trail-card p-6 space-y-4">
          <h2 className="text-lg font-semibold">
            Ingested Documents ({documents.length})
          </h2>
          <div className="space-y-2.5">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
              >
                <div>
                  <p className="text-sm font-semibold">{doc.filename}</p>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    Type: {doc.doc_type} · {doc.word_count} words
                    {doc.video_minutes > 0 ? ` · ${doc.video_minutes}m media` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 text-xs font-medium tag-sage">
                    {doc.total_chunks} chunks ({doc.dup_chunks} dup)
                  </span>
                  <span
                    className={`px-3 py-1 text-xs font-semibold ${
                      doc.status === "processed" ? "tag-sage" : "tag-warm"
                    }`}
                  >
                    {doc.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
