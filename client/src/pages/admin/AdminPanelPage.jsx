import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest } from "../../api";
import { useAuth } from "../../AuthContext";
import { Navbar } from "../../components/Navbar";
import { SeasonalHeader } from "../../components/SeasonalHeader";

export function AdminPanelPage() {
  const { user: currentUser } = useAuth();
  const [tab, setTab] = useState("users");
  const [data, setData] = useState(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [newUser, setNewUser] = useState({
    name: "",
    username: "",
    email: "",
    password: "",
    role: "learner",
  });

  async function loadOverview() {
    try {
      const res = await apiRequest("/admin/overview");
      setData(res);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  function notify(msg) {
    setError("");
    setMessage(msg);
    setTimeout(() => setMessage(""), 4000);
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    setError("");
    try {
      await apiRequest("/admin/users", {
        method: "POST",
        body: JSON.stringify(newUser),
      });
      setNewUser({ name: "", username: "", email: "", password: "", role: "learner" });
      notify("User account created.");
      loadOverview();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRoleChange(userId, role) {
    setError("");
    try {
      await apiRequest(`/admin/users/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      notify("User role updated.");
      loadOverview();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteUser(userId) {
    setError("");
    try {
      await apiRequest(`/admin/users/${userId}`, { method: "DELETE" });
      notify("User removed.");
      loadOverview();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteDoc(docId) {
    setError("");
    try {
      await apiRequest(`/admin/documents/${docId}`, { method: "DELETE" });
      notify("Document deleted.");
      loadOverview();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleConceptUpdate(conceptId, patch) {
    setError("");
    try {
      await apiRequest(`/admin/concepts/${conceptId}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      notify("Concept updated and learner plans refreshed.");
      loadOverview();
    } catch (err) {
      setError(err.message);
    }
  }

  const users = data?.users || [];
  const docs = data?.dedupReport?.documents || [];
  const concepts = data?.concepts || [];
  const failedConcepts = data?.failedConcepts || [];
  const learners = users.filter((u) => u.role === "learner");

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 flex-1 space-y-6">
        <SeasonalHeader
          title="SkillPath Admin Panel"
          subtitle="Manage users and roles, review training materials and duplicate chunks, tune AI-generated concepts, and monitor learner progress."
        >
          <div className="flex flex-wrap gap-2">
            <Link to="/trainer/upload" className="px-4 py-1.5 text-xs btn-primary">
              Upload Materials
            </Link>
            <Link to="/trainer/dedup-report" className="px-4 py-1.5 text-xs btn-secondary">
              Dedup Report
            </Link>
          </div>
        </SeasonalHeader>

        {/* Dark green Admin Overview Card */}
        {data && (
          <section
            aria-label="Platform administration summary"
            className="p-6 sm:p-8 rounded-[26px]"
            style={{ backgroundColor: "#1F3B32", color: "#EEF1EC" }}
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl" style={{ backgroundColor: "#172E26" }}>
                <p className="text-xs opacity-75">Total Users</p>
                <p className="text-2xl font-bold mt-1">{users.length}</p>
              </div>
              <div className="p-4 rounded-2xl" style={{ backgroundColor: "#172E26" }}>
                <p className="text-xs opacity-75">Documents</p>
                <p className="text-2xl font-bold mt-1">{docs.length}</p>
              </div>
              <div className="p-4 rounded-2xl" style={{ backgroundColor: "#172E26" }}>
                <p className="text-xs opacity-75">Duplicate Chunks Removed</p>
                <p className="text-2xl font-bold mt-1" style={{ color: "#F3C89B" }}>
                  {data.dedupReport?.pctRemoved || 0}%
                </p>
              </div>
              <div className="p-4 rounded-2xl" style={{ backgroundColor: "#172E26" }}>
                <p className="text-xs opacity-75">Extracted Concepts</p>
                <p className="text-2xl font-bold mt-1">{concepts.length}</p>
              </div>
            </div>
          </section>
        )}

        {message && (
          <div role="status" className="px-5 py-3 text-sm rounded-3xl tag-sage font-medium">
            {message}
          </div>
        )}
        {error && (
          <div role="alert" className="px-5 py-3 text-sm rounded-3xl tag-warm font-medium">
            {error}
          </div>
        )}

        {/* Pill Tabs */}
        <div role="tablist" aria-label="Admin sections" className="flex flex-wrap gap-2">
          {[
            { id: "users", label: `Users & Roles (${users.length})` },
            { id: "materials", label: `Materials & Duplicates (${docs.length})` },
            { id: "concepts", label: `AI Concepts (${concepts.length})` },
            { id: "progress", label: `Learner Progress (${learners.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`px-4 py-2 text-xs font-semibold trail-pill cursor-pointer ${
                tab === item.id ? "btn-primary" : "btn-secondary"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* TAB 1: USERS & ROLES */}
        {tab === "users" && (
          <div className="space-y-6">
            <form onSubmit={handleCreateUser} className="trail-card p-6 space-y-4">
              <h2 className="text-lg font-semibold">Create User Account</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <input
                  type="text"
                  required
                  aria-label="Full name"
                  placeholder="Full name"
                  value={newUser.name}
                  onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                  className="px-3.5 py-2 text-sm rounded-2xl border"
                  style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                />
                <input
                  type="text"
                  required
                  aria-label="Username"
                  placeholder="Username"
                  value={newUser.username}
                  onChange={(e) => setNewUser({ ...newUser, username: e.target.value })}
                  className="px-3.5 py-2 text-sm rounded-2xl border"
                  style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                />
                <input
                  type="email"
                  required
                  aria-label="Email"
                  placeholder="Email"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  className="px-3.5 py-2 text-sm rounded-2xl border"
                  style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  aria-label="Password"
                  placeholder="Password (6+ chars)"
                  value={newUser.password}
                  onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                  className="px-3.5 py-2 text-sm rounded-2xl border"
                  style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                />
                <select
                  aria-label="Role"
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                  className="px-3.5 py-2 text-sm rounded-2xl border"
                  style={{ backgroundColor: "var(--bg)", borderColor: "var(--border)" }}
                >
                  <option value="learner">Learner</option>
                  <option value="trainer">Trainer</option>
                  <option value="admin">Admin</option>
                </select>
              </div>
              <button type="submit" className="px-5 py-2 text-xs btn-primary cursor-pointer">
                Add User
              </button>
            </form>

            <section className="trail-card p-6 space-y-3">
              <h2 className="text-lg font-semibold">Registered Accounts</h2>
              {users.map((u) => (
                <div
                  key={u.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                >
                  <div>
                    <p className="text-sm font-semibold">
                      {u.name} <span className="text-xs font-normal" style={{ color: "var(--muted)" }}>({u.username || u.email})</span>
                    </p>
                    <p className="text-xs" style={{ color: "var(--muted)" }}>
                      {u.email}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Change role for ${u.name}`}
                      value={u.role}
                      disabled={u.id === currentUser?.id}
                      onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      className="px-3 py-1.5 text-xs rounded-full border"
                      style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
                    >
                      <option value="learner">learner</option>
                      <option value="trainer">trainer</option>
                      <option value="admin">admin</option>
                    </select>
                    <button
                      type="button"
                      disabled={u.id === currentUser?.id}
                      onClick={() => handleDeleteUser(u.id)}
                      className="px-3 py-1.5 text-xs font-semibold tag-warm disabled:opacity-40 cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </section>
          </div>
        )}

        {/* TAB 2: MATERIALS & DUPLICATES */}
        {tab === "materials" && (
          <section className="trail-card p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Training Materials Library</h2>
              <Link to="/trainer/upload" className="px-4 py-1.5 text-xs btn-primary">
                Upload More Files
              </Link>
            </div>
            {docs.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
              >
                <div>
                  <p className="text-sm font-semibold">{doc.filename}</p>
                  <p className="text-xs" style={{ color: "var(--muted)" }}>
                    {doc.doc_type} · {doc.word_count} words · {doc.total_chunks} chunks ({doc.dup_chunks} duplicates)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteDoc(doc.id)}
                  className="px-3 py-1.5 text-xs font-semibold tag-warm cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ))}
          </section>
        )}

        {/* TAB 3: AI CONCEPTS */}
        {tab === "concepts" && (
          <section className="trail-card p-6 space-y-3">
            <h2 className="text-lg font-semibold">AI-Generated Concepts & Priority Categories</h2>
            {concepts.map((c) => (
              <div
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border"
                style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
              >
                <div className="max-w-xl">
                  <p className="text-sm font-semibold">
                    {c.name} ({c.estimated_hours}h)
                  </p>
                  <p className="text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                    {c.summary}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Category for ${c.name}`}
                    value={c.category}
                    onChange={(e) => handleConceptUpdate(c.id, { category: e.target.value })}
                    className="px-3 py-1.5 text-xs rounded-full border"
                    style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
                  >
                    <option value="foundational">foundational</option>
                    <option value="production_critical">production_critical</option>
                    <option value="advanced">advanced</option>
                    <option value="optional">optional</option>
                  </select>
                  <select
                    aria-label={`Difficulty for ${c.name}`}
                    value={c.difficulty}
                    onChange={(e) =>
                      handleConceptUpdate(c.id, { difficulty: Number(e.target.value) })
                    }
                    className="px-3 py-1.5 text-xs rounded-full border"
                    style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
                  >
                    <option value={1.0}>1.0x</option>
                    <option value={1.3}>1.3x</option>
                    <option value={1.6}>1.6x</option>
                  </select>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* TAB 4: LEARNER PROGRESS */}
        {tab === "progress" && (
          <div className="space-y-6">
            <section className="trail-card p-6 space-y-3">
              <h2 className="text-lg font-semibold">Learner Schedules & Coverage</h2>
              {learners.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                >
                  <div>
                    <p className="text-sm font-semibold">{l.name}</p>
                    <p className="text-xs" style={{ color: "var(--muted)" }}>
                      {l.email} · {l.initial_weeks ?? 3}wk ({l.hours_per_day ?? 6}h/day) →{" "}
                      {l.on_job_hours_week ?? 3}h/wk on-the-job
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
            </section>

            <section className="trail-card p-6 space-y-3">
              <h2 className="text-lg font-semibold">Concept Quiz Performance</h2>
              {failedConcepts.map((fc) => (
                <div
                  key={fc.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-2xl border"
                  style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
                >
                  <div>
                    <p className="text-sm font-semibold">{fc.name}</p>
                    <p className="text-xs" style={{ color: "var(--muted)" }}>
                      {fc.category.replace("_", " ")} · {fc.attempts} attempt(s)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-3 py-1 text-xs font-semibold ${fc.fail_count > 0 ? "tag-warm" : "tag-sage"}`}>
                      {fc.fail_count || 0} failed (&lt;60%)
                    </span>
                    <span className="px-3 py-1 text-xs font-semibold tag-sage">
                      Avg {fc.avg_score ?? "—"}%
                    </span>
                  </div>
                </div>
              ))}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
