import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../../api";
import { Navbar } from "../../components/Navbar";
import { SeasonalHeader } from "../../components/SeasonalHeader";

export function ReviewsPage() {
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    apiRequest("/learner/reviews").then((res) => setReviews(res.reviews || []));
  }, []);

  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 space-y-6">
        <SeasonalHeader
          title="Spaced Repetition Reviews"
          subtitle="SM-2 schedule (1, 3, 7, 14 days) keeps production-critical system concepts fresh over time."
        />

        <section className="trail-card p-6 space-y-3">
          {reviews.length === 0 ? (
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              Complete any module 5-MCQ check-in on your trail to populate your spaced repetition queue.
            </p>
          ) : (
            reviews.map((r) => {
              const due = r.due_date <= today;
              return (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 rounded-2xl border"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`px-2.5 py-0.5 text-xs font-semibold ${due ? "tag-warm" : "tag-sage"}`}>
                        {due ? "Due now" : `Due ${r.due_date}`}
                      </span>
                      <span className="text-xs" style={{ color: "var(--muted)" }}>
                        Interval {r.interval_days}d · Ease {r.ease} · Last score {r.last_score}%
                      </span>
                    </div>
                    <h2 className="text-base font-semibold mt-1">{r.name}</h2>
                  </div>

                  <Link
                    to={`/learner/quiz/${r.concept_id}`}
                    className="px-4 py-2 text-xs btn-primary"
                  >
                    Review Check-in
                  </Link>
                </div>
              );
            })
          )}
        </section>
      </main>
    </div>
  );
}
