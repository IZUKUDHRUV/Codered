import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "../api";
import { useAuth } from "../AuthContext";
import { Navbar } from "../components/Navbar";
import { SeasonalHeader } from "../components/SeasonalHeader";

export function LoginPage() {
  const { loginSuccess } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiRequest("/auth/login", {
        method: "POST",
        body: JSON.stringify({ identifier: email.trim(), password }),
      });
      loginSuccess(data);
      if (data.user.role === "admin") navigate("/admin");
      else if (data.user.role === "trainer") navigate("/trainer/upload");
      else navigate("/learner/dashboard");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 flex-1">
        <SeasonalHeader
          title="Welcome back to SkillPath"
          subtitle="Adaptive AI training plans built from legacy engineering docs, deduplicated and paced around your real schedule."
        />

        <div className="trail-card p-6 sm:p-8 max-w-md mx-auto">
          <h2 className="text-xl font-semibold mb-1">Sign in</h2>
          <p className="text-sm mb-5" style={{ color: "var(--muted)" }}>
            Use your trainer or learner account to continue.
          </p>

          {error && (
            <div
              role="alert"
              className="mb-4 px-4 py-3 text-sm rounded-2xl tag-warm"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium mb-1">
                Username or Email
              </label>
              <input
                id="login-email"
                type="text"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Admin1 or you@skillpath.dev"
                className="w-full px-4 py-2.5 text-sm rounded-2xl border"
                style={{
                  backgroundColor: "var(--bg)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>

            <div>
              <label htmlFor="login-pass" className="block text-sm font-medium mb-1">
                Password
              </label>
              <input
                id="login-pass"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full px-4 py-2.5 text-sm rounded-2xl border"
                style={{
                  backgroundColor: "var(--bg)",
                  borderColor: "var(--border)",
                  color: "var(--text)",
                }}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-5 text-sm btn-primary cursor-pointer disabled:opacity-60"
            >
              {loading ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <p className="mt-5 text-sm text-center" style={{ color: "var(--muted)" }}>
            New engineer?{" "}
            <Link to="/register" className="font-semibold underline" style={{ color: "var(--primary)" }}>
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
