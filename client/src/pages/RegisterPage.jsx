import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { apiRequest } from "../api";
import { useAuth } from "../AuthContext";
import { Navbar } from "../components/Navbar";
import { SeasonalHeader } from "../components/SeasonalHeader";

export function RegisterPage() {
  const { loginSuccess } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("learner");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiRequest("/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password, role }),
      });
      loginSuccess(data);
      navigate(data.user.role === "trainer" ? "/trainer/upload" : "/learner/setup");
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
          title="Start your learning trail"
          subtitle="Create a learner or trainer profile to generate or curate adaptive engineering paths."
        />

        <div className="trail-card p-6 sm:p-8 max-w-md mx-auto">
          <h2 className="text-xl font-semibold mb-4">Create account</h2>

          {error && (
            <div role="alert" className="mb-4 px-4 py-3 text-sm rounded-2xl tag-warm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reg-name" className="block text-sm font-medium mb-1">
                Full name
              </label>
              <input
                id="reg-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-2.5 text-sm rounded-2xl border"
                style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium mb-1">
                Work email
              </label>
              <input
                id="reg-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-2.5 text-sm rounded-2xl border"
                style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
              />
            </div>

            <div>
              <label htmlFor="reg-pass" className="block text-sm font-medium mb-1">
                Password (min 6 characters)
              </label>
              <input
                id="reg-pass"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 text-sm rounded-2xl border"
                style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
              />
            </div>

            <div>
              <label htmlFor="reg-role" className="block text-sm font-medium mb-1">
                Role
              </label>
              <select
                id="reg-role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-4 py-2.5 text-sm rounded-2xl border"
                style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
              >
                <option value="learner">Learner (Novice Engineer)</option>
                <option value="trainer">Trainer (Curriculum Lead)</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-5 text-sm btn-primary cursor-pointer disabled:opacity-60"
            >
              {loading ? "Creating account..." : "Create account"}
            </button>
          </form>

          <p className="mt-5 text-sm text-center" style={{ color: "var(--muted)" }}>
            Already registered?{" "}
            <Link to="/login" className="font-semibold underline" style={{ color: "var(--primary)" }}>
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
