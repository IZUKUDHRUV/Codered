import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import { Navbar } from "../../components/Navbar";
import { SeasonalHeader } from "../../components/SeasonalHeader";

export function DriftRadarPage() {
  const [data, setData] = useState({ conflicts: [], openCount: 0, resolvedCount: 0 });
  const [drafts, setDrafts] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [message, setMessage] = useState("");

  async function loadConflicts() {
    const res = await apiRequest("/trainer/conflicts");
    setData(res);
    const nextDrafts = {};
    for (const c of res.conflicts || []) {
      nextDrafts[c.id] = c.canonical_truth || "";
    }
    setDrafts(nextDrafts);
  }

  useEffect(() => {
    loadConflicts();
  }, []);

  async function handleResolve(id) {
    setSavingId(id);
    try {
      const res = await apiRequest(`/trainer/conflicts/${id}/resolve`, {
        method: "POST",
        body: JSON.stringify({ canonical_truth: drafts[id] }),
      });
      setData((prev) => ({
        ...prev,
        conflicts: res.conflicts,
        openCount: res.conflicts.filter((c) => c.status === "open").length,
        resolvedCount: res.conflicts.filter((c) => c.status === "resolved").length,
      }));
      setMessage("Canonical truth pinned — learners now see this Legacy Trap warning on their trail.");
      setTimeout(() => setMessage(""), 4500);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 space-y-6">
        <SeasonalHeader
          title="Knowledge Drift & Contradiction Radar"
          subtitle="Detects conflicting rules, thresholds, and deprecated protocols across decades of legacy documents before novice engineers ship them."
        />

        <section
          aria-label="Contradiction radar summary"
          className="p-6 sm:p-8 rounded-[26px]"
          style={{ backgroundColor: "#1F3B32", color: "#EEF1EC" }}
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl" style={{ backgroundColor: "#172E26" }}>
              <p className="text-xs opacity-75">Open Contradictions</p>
              <p className="text-2xl font-bold mt-1" style={{ color: "#F3C89B" }}>
                {data.openCount}
              </p>
            </div>
            <div className="p-4 rounded-2xl" style={{ backgroundColor: "#172E26" }}>
              <p className="text-xs opacity-75">Resolved Legacy Traps</p>
              <p className="text-2xl font-bold mt-1">{data.resolvedCount}</p>
            </div>
            <div className="p-4 rounded-2xl" style={{ backgroundColor: "#172E26" }}>
              <p className="text-xs opacity-75">Total Cross-Era Conflicts</p>
              <p className="text-2xl font-bold mt-1">{data.conflicts.length}</p>
            </div>
          </div>
        </section>

        {message && (
          <div role="status" className="px-5 py-3 text-sm rounded-3xl tag-sage font-medium">
            {message}
          </div>
        )}

        <section aria-label="Detected contradictions" className="space-y-4">
          {data.conflicts.length === 0 ? (
            <div className="trail-card p-6 text-sm" style={{ color: "var(--muted)" }}>
              No cross-document contradictions detected yet.
            </div>
          ) : (
            data.conflicts.map((cf) => (
              <article key={cf.id} className="trail-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-3 py-1 text-xs font-semibold ${cf.severity === "high" ? "tag-warm" : "tag-sage"}`}>
                      {cf.severity.toUpperCase()} · {cf.conflict_type.replace("_", " ")}
                    </span>
                    {cf.concept_name && (
                      <span className="text-xs font-medium" style={{ color: "var(--muted)" }}>
                        Concept: {cf.concept_name}
                      </span>
                    )}
                  </div>
                  <span className={`px-3 py-1 text-xs font-semibold ${cf.status === "open" ? "tag-warm" : "tag-sage"}`}>
                    {cf.status === "open" ? "Needs Resolution" : "Pinned to Learner Trail"}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div
                    className="p-4 rounded-2xl border space-y-1"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                  >
                    <p className="text-xs font-semibold" style={{ color: "var(--warm-text)" }}>
                      Conflicting / Older Source: {cf.doc_a_name}
                    </p>
                    <p className="text-sm">{cf.claim_a}</p>
                  </div>
                  <div
                    className="p-4 rounded-2xl border space-y-1"
                    style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                  >
                    <p className="text-xs font-semibold" style={{ color: "var(--primary)" }}>
                      Competing / Canonical Source: {cf.doc_b_name}
                    </p>
                    <p className="text-sm">{cf.claim_b}</p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor={`truth-${cf.id}`} className="block text-xs font-semibold">
                    Canonical Truth Shown to Learners
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      id={`truth-${cf.id}`}
                      type="text"
                      value={drafts[cf.id] ?? ""}
                      onChange={(e) => setDrafts({ ...drafts, [cf.id]: e.target.value })}
                      className="flex-1 px-4 py-2 text-sm rounded-2xl border"
                      style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                    />
                    <button
                      type="button"
                      disabled={savingId === cf.id}
                      onClick={() => handleResolve(cf.id)}
                      className="px-5 py-2 text-xs btn-primary cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {savingId === cf.id
                        ? "Saving..."
                        : cf.status === "resolved"
                        ? "Update Warning"
                        : "Pin Truth & Warn Learners"}
                    </button>
                  </div>
                </div>
              </article>
            ))
          )}
        </section>
      </main>
    </div>
  );
}
