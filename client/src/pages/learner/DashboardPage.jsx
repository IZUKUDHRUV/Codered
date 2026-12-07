import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../../api";
import { Navbar } from "../../components/Navbar";
import { SeasonalHeader } from "../../components/SeasonalHeader";

function TrailMilestone({ item, warnings = [] }) {
  const isDone = item.status === "done";
  const isCurrent = item.status === "current" || item.status === "needs_review";
  const isDeferred = item.status === "deferred";

  return (
    <div className={`relative pl-10 pb-6 ${isDeferred ? "opacity-60" : ""}`}>
      {/* Dotted trail line */}
      <span
        aria-hidden="true"
        className="absolute left-3.5 top-7 bottom-0 w-0 border-l-2 border-dotted"
        style={{ borderColor: "var(--border)" }}
      />

      {/* Milestone marker */}
      <span
        aria-hidden="true"
        className="absolute left-0 top-1.5 h-7 w-7 rounded-full flex items-center justify-center border-2"
        style={{
          backgroundColor: isDone ? "var(--primary)" : "var(--card)",
          borderColor: isDone
            ? "var(--primary)"
            : isCurrent
            ? "var(--peach)"
            : "var(--border)",
          boxShadow: isCurrent ? "0 0 0 4px var(--warm)" : "none",
          color: isDone ? "var(--primary-fg)" : "var(--text)",
        }}
      >
        {isDone ? (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        ) : (
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: isCurrent ? "var(--warm-text)" : "var(--border)" }}
          />
        )}
      </span>

      <article className="trail-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-3 py-0.5 text-xs font-semibold ${
                item.category === "production_critical" ? "tag-warm" : "tag-sage"
              }`}
            >
              {item.category.replace("_", " ")}
            </span>
            {item.week && (
              <span className="text-xs font-medium" style={{ color: "var(--muted)" }}>
                Week {item.week}
              </span>
            )}
            <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
              {item.estimated_hours}h
            </span>
          </div>

          {!isDeferred && (
            <Link
              to={`/learner/quiz/${item.concept_id}`}
              className="px-4 py-1.5 text-xs btn-primary"
            >
              {isDone ? "Retake 5-MCQ" : "Start 5-MCQ Check-in"}
            </Link>
          )}
        </div>

        <div>
          <h3 className="text-lg font-semibold">{item.name}</h3>
          <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
            {item.summary}
          </p>
        </div>

        <p className="text-xs font-medium" style={{ color: "var(--primary)" }}>
          Why first: {item.why_first}
        </p>

        {warnings.length > 0 && (
          <div className="space-y-1.5">
            {warnings.map((w) => (
              <div key={w.id} className="px-3.5 py-2 text-xs rounded-2xl tag-warm">
                <strong>Legacy Trap Resolved ({w.doc_a_name} vs {w.doc_b_name}):</strong>{" "}
                {w.canonical_truth}
              </div>
            ))}
          </div>
        )}

        {item.sources?.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {item.sources.map((s, idx) => (
              <span key={idx} className="px-2.5 py-0.5 text-[11px] tag-sage">
                {s.filename} ({s.doc_type})
              </span>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}

export function DashboardPage() {
  const [data, setData] = useState(null);

  useEffect(() => {
    apiRequest("/learner/plan").then(setData);
  }, []);

  if (!data) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="max-w-5xl w-full mx-auto px-4 py-12 text-sm" style={{ color: "var(--muted)" }}>
          Loading your learning trail...
        </main>
      </div>
    );
  }

  const { plan, version, change_summary, dueTodayCount, legacyWarnings = {} } = data;
  const initialItems = (plan.items || []).filter((i) => i.phase === "initial");
  const onJobItems = (plan.items || []).filter((i) => i.phase === "on_job");
  const deferredItems = plan.deferred || [];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 space-y-6">
        <SeasonalHeader
          title="Your Adaptive Learning Trail"
          subtitle="Foundational and production-critical concepts stay up front; remaining topics adapt to your weekly on-the-job pace."
        >
          {/* Header Stat Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3.5 py-1.5 text-xs font-semibold tag-sage">
              Path {plan.total_path_hours}h
            </span>
            <span className="px-3.5 py-1.5 text-xs font-semibold tag-sage">
              Your budget {plan.constraints?.available_hours}h
            </span>
            <span className="px-3.5 py-1.5 text-xs font-semibold tag-warm">
              {plan.coverage_pct}% coverage
            </span>
          </div>
        </SeasonalHeader>

        {/* Dark green "Your path shifted a little" card + reviews due */}
        <section
          aria-label="Latest adaptation and reviews due"
          className="p-6 rounded-[26px] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ backgroundColor: "#1F3B32", color: "#EEF1EC" }}
        >
          <div>
            <span className="text-xs uppercase tracking-wider opacity-75">
              Plan v{version}
            </span>
            <h2 className="text-xl font-semibold mt-0.5">Your path shifted a little</h2>
            <p className="text-sm mt-1 opacity-90">{change_summary}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              to="/learner/reviews"
              className="px-4 py-2 text-xs font-semibold trail-pill"
              style={{ backgroundColor: "#F3C89B", color: "#1F2D27" }}
            >
              {dueTodayCount} review(s) due
            </Link>
            <Link
              to="/learner/simulator"
              className="px-4 py-2 text-xs font-semibold trail-pill"
              style={{ backgroundColor: "#8FC1A9", color: "#10201A" }}
            >
              Day-1 Incident Drill
            </Link>
            <Link
              to="/learner/setup"
              className="px-4 py-2 text-xs font-semibold trail-pill border"
              style={{ borderColor: "#8FC1A9", color: "#EEF1EC" }}
            >
              Adjust time
            </Link>
          </div>
        </section>

        {/* Phase 1: Initial training */}
        <section aria-label="Initial training milestones" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">Initial training</h2>
            <span className="text-xs font-medium" style={{ color: "var(--muted)" }}>
              {plan.constraints?.initial_weeks} wk · {plan.constraints?.hours_per_day}h/day
            </span>
          </div>
          <div className="pt-2">
            {initialItems.map((it) => (
              <TrailMilestone
                key={it.concept_id}
                item={it}
                warnings={legacyWarnings[it.concept_id] || []}
              />
            ))}
          </div>
        </section>

        {/* Phase 2: On the job */}
        {onJobItems.length > 0 && (
          <section aria-label="On the job milestones" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">On the job</h2>
              <span className="text-xs font-medium" style={{ color: "var(--muted)" }}>
                {plan.constraints?.on_job_hours_week}h/week
              </span>
            </div>
            <div className="pt-2">
              {onJobItems.map((it) => (
                <TrailMilestone
                  key={it.concept_id}
                  item={it}
                  warnings={legacyWarnings[it.concept_id] || []}
                />
              ))}
            </div>
          </section>
        )}

        {/* Deferred overflow */}
        {deferredItems.length > 0 && (
          <section aria-label="Deferred topics" className="space-y-3">
            <h2 className="text-xl font-semibold">Deferred beyond current budget</h2>
            <div className="pt-2">
              {deferredItems.map((it) => (
                <TrailMilestone
                  key={it.concept_id}
                  item={it}
                  warnings={legacyWarnings[it.concept_id] || []}
                />
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
