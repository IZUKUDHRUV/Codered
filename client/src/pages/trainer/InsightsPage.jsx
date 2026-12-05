import { useEffect, useState } from "react";
import { apiRequest } from "../../api";
import { Navbar } from "../../components/Navbar";
import { SeasonalHeader } from "../../components/SeasonalHeader";

export function InsightsPage() {
  const [data, setData] = useState({ failedConcepts: [], learners: [] });

  useEffect(() => {
    apiRequest("/trainer/insights").then(setData);
  }, []);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 space-y-6">
        <SeasonalHeader
          title="Curriculum Insights & Learner Progress"
          subtitle="Spot the concepts engineers struggle with most (<60% check-ins) and track individualized onboarding coverage."
        />

        <section aria-label="Most failed concepts" className="trail-card p-6 space-y-4">
          <h2 className="text-lg font-semibold">Most-Failed & Challenging Concepts</h2>
          <div className="space-y-2.5">
            {data.failedConcepts.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
              >
                <div>
                  <p className="text-sm font-semibold">{c.name}</p>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    Category: {c.category.replace("_", " ")} · {c.attempts} quiz attempt(s)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 text-xs font-semibold ${
                      c.fail_count > 0 ? "tag-warm" : "tag-sage"
                    }`}
                  >
                    {c.fail_count || 0} failed (&lt;60%)
                  </span>
                  <span className="px-3 py-1 text-xs font-semibold tag-sage">
                    Avg {c.avg_score ?? "—"}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section aria-label="Enrolled learners" className="trail-card p-6 space-y-4">
          <h2 className="text-lg font-semibold">Enrolled Learners</h2>
          <div className="space-y-2.5">
            {data.learners.map((l) => (
              <div
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
              >
                <div>
                  <p className="text-sm font-semibold">{l.name}</p>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    {l.email} · {l.initial_weeks}wk ({l.hours_per_day}h/day) →{" "}
                    {l.on_job_hours_week}h/wk on-the-job
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 text-xs font-semibold tag-sage">
                    Plan v{l.plan_version || 1}
                  </span>
                  <span className="px-3 py-1 text-xs font-semibold tag-warm">
                    {l.coverage_pct ?? 0}% coverage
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
