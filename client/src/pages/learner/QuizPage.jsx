import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { apiRequest } from "../../api";
import { Navbar } from "../../components/Navbar";
import { SeasonalHeader } from "../../components/SeasonalHeader";

export function QuizPage() {
  const { id } = useParams();
  const [payload, setPayload] = useState(null);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState([]);
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest(`/learner/quiz/${id}`).then((res) => {
      setPayload(res);
      setAnswers(new Array(res.questions.length).fill(-1));
    });
  }, [id]);

  async function handleSubmit() {
    setSubmitting(true);
    try {
      const res = await apiRequest(`/learner/quiz/${id}`, {
        method: "POST",
        body: JSON.stringify({ answers, questions: payload.questions }),
      });
      setResult(res);
    } finally {
      setSubmitting(false);
    }
  }

  if (!payload) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="max-w-4xl w-full mx-auto px-4 py-12 text-sm" style={{ color: "var(--muted)" }}>
          Preparing 5-MCQ concept check-in...
        </main>
      </div>
    );
  }

  const { concept, questions } = payload;
  const q = questions[currentIdx];

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 space-y-6">
        <SeasonalHeader
          title={`Check-in: ${concept.name}`}
          subtitle="5-question mastery check-in that tunes your spaced repetition intervals and adaptive roadmap."
        />

        {/* "No pressure" + spaced review note */}
        <aside className="trail-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">No pressure</h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
              Scoring under 60% simply schedules a 1-day SM-2 review and pauses dependent modules; scoring over 85% pulls your next topic forward.
            </p>
          </div>
          <span className="px-3.5 py-1 text-xs font-semibold tag-sage shrink-0">
            SM-2 intervals: 1, 3, 7, 14d
          </span>
        </aside>

        {result ? (
          <section className="trail-card p-6 sm:p-8 space-y-4">
            <span className={`inline-block px-3.5 py-1 text-xs font-semibold ${result.score_pct < 60 ? "tag-warm" : "tag-sage"}`}>
              Score: {result.score_pct}% ({result.correct}/{result.total})
            </span>
            <h2 className="text-2xl font-semibold">{result.change_summary}</h2>
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              Plan updated to v{result.version} · Next spaced review due {result.due_date} (every {result.interval_days}d).
            </p>
            <div className="space-y-2 pt-2">
              {questions.map((item, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl border text-xs"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                >
                  <p className="font-semibold">
                    {idx + 1}. {item.question}
                  </p>
                  <p className="mt-1" style={{ color: "var(--muted)" }}>
                    {item.explanation}
                  </p>
                </div>
              ))}
            </div>
            <Link to="/learner/dashboard" className="inline-block px-5 py-2.5 text-sm btn-primary">
              Back to My Trail
            </Link>
          </section>
        ) : (
          <section className="trail-card p-6 sm:p-8 space-y-6">
            {/* Dot progress */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2" aria-label="Question progress">
                {questions.map((_, idx) => {
                  const active = idx === currentIdx;
                  const answered = answers[idx] !== -1;
                  return (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Go to question ${idx + 1}`}
                      onClick={() => setCurrentIdx(idx)}
                      className="h-3 rounded-full transition-all cursor-pointer"
                      style={{
                        width: active ? 26 : 12,
                        backgroundColor: active
                          ? "var(--primary)"
                          : answered
                          ? "var(--peach)"
                          : "var(--border)",
                      }}
                    />
                  );
                })}
              </div>
              <span className="text-xs font-medium" style={{ color: "var(--muted)" }}>
                Question {currentIdx + 1} of {questions.length}
              </span>
            </div>

            <h2 className="text-xl font-semibold">{q.question}</h2>

            {/* Big answer tiles */}
            <div className="grid grid-cols-1 gap-3">
              {q.options.map((opt, optIdx) => {
                const selected = answers[currentIdx] === optIdx;
                return (
                  <button
                    key={optIdx}
                    type="button"
                    onClick={() => {
                      const next = [...answers];
                      next[currentIdx] = optIdx;
                      setAnswers(next);
                    }}
                    className="w-full text-left p-4 sm:p-5 rounded-3xl border text-sm font-medium transition cursor-pointer"
                    style={{
                      backgroundColor: selected ? "var(--sage)" : "var(--bg)",
                      borderColor: selected ? "var(--primary)" : "var(--border)",
                      color: "var(--text)",
                    }}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="px-4 py-2 text-xs btn-secondary disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>

              {currentIdx < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="px-5 py-2 text-xs btn-primary cursor-pointer"
                >
                  Next question
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting || answers.some((a) => a === -1)}
                  onClick={handleSubmit}
                  className="px-6 py-2.5 text-sm btn-primary disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Adapting plan..." : "Submit Check-in"}
                </button>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
