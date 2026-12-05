import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import { Navbar } from "../../components/Navbar";
import { SeasonalHeader } from "../../components/SeasonalHeader";

export function DedupReportPage() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    apiRequest("/trainer/dedup-report")
      .then(setReport)
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 space-y-6">
        <SeasonalHeader
          title="Deduplication & Overlap Report"
          subtitle="Chunks compared with cosine similarity: >0.92 marked duplicate (newest kept), 0.80–0.92 flagged as conceptual overlap."
        />

        {error && (
          <div role="alert" className="px-5 py-3 rounded-3xl tag-warm text-sm">
            {error}
          </div>
        )}

        {report && (
          <>
            {/* Dark green Duplicate report stats card */}
            <section
              aria-label="Duplicate report summary"
              className="p-6 sm:p-8 rounded-[26px]"
              style={{ backgroundColor: "#1F3B32", color: "#EEF1EC" }}
            >
              <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
                <div>
                  <span className="text-xs uppercase tracking-wider opacity-75">
                    Duplicate report
                  </span>
                  <h2 className="text-2xl font-semibold mt-1">
                    {report.pctRemoved}% redundant chunks eliminated
                  </h2>
                </div>
                <span
                  className="px-4 py-1.5 text-xs font-semibold trail-pill"
                  style={{ backgroundColor: "#2E5246", color: "#F3C89B" }}
                >
                  Cosine &gt;0.92 Duplicate · 0.80–0.92 Overlap
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl" style={{ backgroundColor: "#172E26" }}>
                  <p className="text-xs opacity-75">Total Chunks</p>
                  <p className="text-2xl font-bold mt-1">{report.totalChunks}</p>
                </div>
                <div className="p-4 rounded-2xl" style={{ backgroundColor: "#172E26" }}>
                  <p className="text-xs opacity-75">Canonical Kept</p>
                  <p className="text-2xl font-bold mt-1">{report.keptChunks}</p>
                </div>
                <div className="p-4 rounded-2xl" style={{ backgroundColor: "#172E26" }}>
                  <p className="text-xs opacity-75">Duplicates Removed</p>
                  <p className="text-2xl font-bold mt-1" style={{ color: "#F3C89B" }}>
                    {report.duplicateChunks}
                  </p>
                </div>
                <div className="p-4 rounded-2xl" style={{ backgroundColor: "#172E26" }}>
                  <p className="text-xs opacity-75">Overlapping Chunks</p>
                  <p className="text-2xl font-bold mt-1">{report.overlappingChunks}</p>
                </div>
              </div>
            </section>

            {/* Top Overlapping Files */}
            <section aria-label="Top overlapping files" className="trail-card p-6 space-y-4">
              <h2 className="text-lg font-semibold">Top Overlapping & Duplicate Files</h2>
              {report.topOverlaps.length === 0 ? (
                <p className="text-sm" style={{ color: "var(--muted)" }}>
                  No duplicate or overlapping chunks detected yet.
                </p>
              ) : (
                <div className="space-y-3">
                  {report.topOverlaps.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border"
                      style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                    >
                      <div className="space-y-0.5">
                        <p className="text-sm font-semibold">
                          {item.source_file} ↔ {item.matched_file}
                        </p>
                        <p className="text-xs" style={{ color: "var(--muted)" }}>
                          {item.chunk_matches} matching chunk(s) · Max cosine similarity{" "}
                          {Math.round(item.max_similarity * 100)}%
                        </p>
                      </div>
                      <span
                        className={`px-3 py-1 text-xs font-semibold ${
                          item.match_type === "duplicate" ? "tag-warm" : "tag-sage"
                        }`}
                      >
                        {item.match_type === "duplicate"
                          ? "Duplicate (>0.92)"
                          : "Overlap (0.80–0.92)"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
