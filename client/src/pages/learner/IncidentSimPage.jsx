import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import { Navbar } from "../../components/Navbar";
import { SeasonalHeader } from "../../components/SeasonalHeader";

export function IncidentSimPage() {
  const [data, setData] = useState(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [selectedOpt, setSelectedOpt] = useState(-1);
  const [diagnosis, setDiagnosis] = useState("");
  const [feedback, setFeedback] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  async function loadSim() {
    const res = await apiRequest("/learner/incident");
    setData(res);
  }

  useEffect(() => {
    loadSim();
  }, []);

  if (!data) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="max-w-5xl w-full mx-auto px-4 py-12 text-sm" style={{ color: "var(--muted)" }}>
          Loading Day-1 Incident Simulator...
        </main>
      </div>
    );
  }

  const scenario = data.scenarios[activeIdx] || data.scenarios[0];

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await apiRequest("/learner/incident", {
        method: "POST",
        body: JSON.stringify({
          scenario_id: scenario.id,
          diagnosis,
          selected_option_index: selectedOpt,
        }),
      });
      setFeedback(res);
      await loadSim();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 space-y-6">
        <SeasonalHeader
          title="Day-1 Incident Readiness Simulator"
          subtitle="Practice diagnosing real production outages drawn from the system corpus—and spot misleading legacy shortcuts before your first on-call shift."
        >
          <span className="px-4 py-1.5 text-xs font-semibold tag-sage">
            {data.avgReadiness !== null
              ? `Incident Readiness: ${data.avgReadiness}%`
              : "No drills completed yet"}
          </span>
        </SeasonalHeader>

        {/* Scenario Selector */}
        <div className="flex flex-wrap gap-2">
          {data.scenarios.map((sc, idx) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => {
                setActiveIdx(idx);
                setSelectedOpt(-1);
                setDiagnosis("");
                setFeedback(null);
              }}
              className={`px-4 py-2 text-xs font-semibold trail-pill cursor-pointer ${
                idx === activeIdx ? "btn-primary" : "btn-secondary"
              }`}
            >
              {sc.severity}: {sc.concept_name}
            </button>
          ))}
        </div>

        {/* Live Incident Card */}
        <form onSubmit={handleSubmit} className="trail-card p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="px-3 py-1 text-xs font-semibold tag-warm">
              {scenario.severity} · {scenario.concept_name}
            </span>
          </div>

          <h2 className="text-xl font-semibold">{scenario.title}</h2>

          <div
            className="p-4 rounded-2xl font-mono text-xs leading-relaxed"
            style={{ backgroundColor: "#172E26", color: "#EEF1EC" }}
          >
            {scenario.alertLog}
          </div>

          <p className="text-sm font-medium">{scenario.prompt}</p>

          <div className="space-y-2.5">
            {scenario.options.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setSelectedOpt(idx)}
                className="w-full text-left p-4 rounded-2xl border text-sm font-medium transition cursor-pointer"
                style={{
                  backgroundColor: selectedOpt === idx ? "var(--sage)" : "var(--bg)",
                  borderColor: selectedOpt === idx ? "var(--primary)" : "var(--border)",
                }}
              >
                {opt}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="diag-notes" className="block text-sm font-medium mb-1">
              Your Root-Cause Diagnosis (2–3 sentences)
            </label>
            <textarea
              id="diag-notes"
              rows={3}
              required
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="Describe the failing invariant, why the legacy shortcut is unsafe, and how you verify recovery..."
              className="w-full px-4 py-3 text-sm rounded-2xl border"
              style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
            />
          </div>

          <button
            type="submit"
            disabled={submitting || selectedOpt === -1}
            className="px-6 py-2.5 text-sm btn-primary cursor-pointer disabled:opacity-50"
          >
            {submitting ? "Grading diagnosis..." : "Submit Incident Triage"}
          </button>
        </form>

        {feedback && (
          <section role="status" className="trail-card p-6 space-y-2">
            <span className={`inline-block px-3.5 py-1 text-xs font-semibold ${feedback.score_pct >= 75 ? "tag-sage" : "tag-warm"}`}>
              Triage Score: {feedback.score_pct}%
            </span>
            <p className="text-sm font-medium">{feedback.feedback}</p>
            {feedback.missed_invariants?.length > 0 && (
              <p className="text-xs" style={{ color: "var(--muted)" }}>
                Keywords to reinforce: {feedback.missed_invariants.join(", ")}
              </p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
