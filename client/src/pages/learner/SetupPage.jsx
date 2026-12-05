import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiRequest } from "../../api";
import { Navbar } from "../../components/Navbar";
import { SeasonalHeader } from "../../components/SeasonalHeader";

export function SetupPage() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    initial_weeks: 3,
    hours_per_day: 6,
    on_job_hours_week: 3,
    target_date: "",
  });
  const [estimate, setEstimate] = useState(null);
  const [latestPlan, setLatestPlan] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest("/learner/setup").then((res) => {
      if (res.profile) {
        setForm({
          initial_weeks: res.profile.initial_weeks ?? 3,
          hours_per_day: res.profile.hours_per_day ?? 6,
          on_job_hours_week: res.profile.on_job_hours_week ?? 3,
          target_date: res.profile.target_date || "",
        });
      }
      setEstimate(res.estimate);
      setLatestPlan(res.latest?.plan || null);
    });
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest("/learner/setup", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          target_date: form.target_date || null,
        }),
      });
      setLatestPlan(res.plan);
      navigate("/learner/dashboard");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 space-y-6">
        <SeasonalHeader
          title="Configure Your Learning Time"
          subtitle="Specify your initial onboarding window and ongoing on-the-job learning budget. SkillPath prioritizes foundational and production-critical concepts first."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSave} className="lg:col-span-7 trail-card p-6 sm:p-8 space-y-5">
            <h2 className="text-xl font-semibold">Time Constraints</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="init-weeks" className="block text-sm font-medium mb-1">
                  Initial training (weeks)
                </label>
                <input
                  id="init-weeks"
                  type="number"
                  min={1}
                  max={12}
                  value={form.initial_weeks}
                  onChange={(e) => setForm({ ...form, initial_weeks: Number(e.target.value) })}
                  className="w-full px-4 py-2.5 text-sm rounded-2xl border"
                  style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                />
              </div>

              <div>
                <label htmlFor="hours-day" className="block text-sm font-medium mb-1">
                  Initial hours / day
                </label>
                <input
                  id="hours-day"
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={12}
                  value={form.hours_per_day}
                  onChange={(e) => setForm({ ...form, hours_per_day: Number(e.target.value) })}
                  className="w-full px-4 py-2.5 text-sm rounded-2xl border"
                  style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                />
              </div>

              <div>
                <label htmlFor="on-job" className="block text-sm font-medium mb-1">
                  On-the-job hours / week
                </label>
                <input
                  id="on-job"
                  type="number"
                  step="0.5"
                  min={1}
                  max={25}
                  value={form.on_job_hours_week}
                  onChange={(e) =>
                    setForm({ ...form, on_job_hours_week: Number(e.target.value) })
                  }
                  className="w-full px-4 py-2.5 text-sm rounded-2xl border"
                  style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                />
              </div>

              <div>
                <label htmlFor="target-date" className="block text-sm font-medium mb-1">
                  Target completion date (optional)
                </label>
                <input
                  id="target-date"
                  type="date"
                  value={form.target_date}
                  onChange={(e) => setForm({ ...form, target_date: e.target.value })}
                  className="w-full px-4 py-2.5 text-sm rounded-2xl border"
                  style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 text-sm btn-primary cursor-pointer disabled:opacity-60"
            >
              {saving ? "Generating plan..." : "Generate Adaptive Plan"}
            </button>
          </form>

          <aside className="lg:col-span-5 trail-card p-6 space-y-4">
            <h2 className="text-lg font-semibold">Estimate vs Available Budget</h2>
            {estimate && latestPlan && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div
                    className="p-3.5 rounded-2xl border"
                    style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                  >
                    <p className="text-xs" style={{ color: "var(--muted)" }}>
                      Full Path Estimate
                    </p>
                    <p className="text-xl font-bold mt-0.5">{estimate.totalHours}h</p>
                  </div>
                  <div
                    className="p-3.5 rounded-2xl border"
                    style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                  >
                    <p className="text-xs" style={{ color: "var(--muted)" }}>
                      Your Available Budget
                    </p>
                    <p className="text-xl font-bold mt-0.5">
                      {latestPlan.constraints?.available_hours}h
                    </p>
                  </div>
                </div>

                <div
                  className="p-3.5 rounded-2xl text-xs border"
                  style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                >
                  <p className="font-semibold mb-1">R4 Duration Formula</p>
                  <p style={{ color: "var(--muted)" }}>{estimate.formulaRule}</p>
                </div>

                <div>
                  <h3 className="text-sm font-semibold mb-1.5">
                    Deferred Topics ({latestPlan.deferred?.length || 0})
                  </h3>
                  {latestPlan.deferred?.length ? (
                    <ul className="space-y-1.5 text-xs" style={{ color: "var(--muted)" }}>
                      {latestPlan.deferred.map((d) => (
                        <li key={d.concept_id} className="px-3 py-2 rounded-xl tag-warm">
                          {d.name} ({d.estimated_hours}h)
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-xs" style={{ color: "var(--muted)" }}>
                      All concepts fit within your current time budget ({latestPlan.coverage_pct}% coverage).
                    </p>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
