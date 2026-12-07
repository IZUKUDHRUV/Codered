import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../AuthContext";
import { useTheme } from "../ThemeContext";

export function Navbar() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();

  const links =
    user?.role === "admin"
      ? [
          { to: "/admin", label: "Admin Panel" },
          { to: "/trainer/upload", label: "Upload" },
          { to: "/trainer/dedup-report", label: "Dedup Report" },
          { to: "/trainer/drift-radar", label: "Drift Radar" },
          { to: "/trainer/concept-map", label: "Concept Map" },
          { to: "/trainer/insights", label: "Insights" },
        ]
      : user?.role === "trainer"
      ? [
          { to: "/trainer/upload", label: "Upload" },
          { to: "/trainer/dedup-report", label: "Dedup Report" },
          { to: "/trainer/drift-radar", label: "Drift Radar" },
          { to: "/trainer/concept-map", label: "Concept Map" },
          { to: "/trainer/insights", label: "Insights" },
        ]
      : user?.role === "learner"
      ? [
          { to: "/learner/dashboard", label: "My Trail" },
          { to: "/learner/simulator", label: "Incident Drill" },
          { to: "/learner/setup", label: "Time Setup" },
          { to: "/learner/reviews", label: "Reviews" },
        ]
      : [];

  function handleSignOut() {
    logout();
    navigate("/login");
  }

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur"
      style={{ backgroundColor: "var(--card)", borderColor: "var(--border)" }}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Link
            to={
              user?.role === "admin"
                ? "/admin"
                : user?.role === "trainer"
                ? "/trainer/upload"
                : user?.role === "learner"
                ? "/learner/dashboard"
                : "/login"
            }
            className="font-serif-display text-xl font-bold tracking-tight"
          >
            SkillPath
          </Link>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-1.5">
            {links.map((lk) => {
              const active = location.pathname.startsWith(lk.to);
              return (
                <Link
                  key={lk.to}
                  to={lk.to}
                  className="px-3.5 py-1.5 text-sm font-medium trail-pill transition"
                  style={{
                    backgroundColor: active ? "var(--primary)" : "transparent",
                    color: active ? "var(--primary-fg)" : "var(--muted)",
                  }}
                >
                  {lk.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="p-2 trail-pill border cursor-pointer"
            style={{ borderColor: "var(--border)", backgroundColor: "var(--bg)" }}
          >
            {theme === "dark" ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>

          {user && (
            <>
              <span
                className="hidden sm:inline-block px-3 py-1 text-xs font-medium tag-sage"
              >
                {user.name} · {user.role}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-3.5 py-1.5 text-xs font-semibold border trail-pill cursor-pointer"
                style={{ borderColor: "var(--border)", color: "var(--text)" }}
              >
                Sign out
              </button>
            </>
          )}
        </div>
      </div>

      {links.length > 0 && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden flex items-center gap-1.5 px-4 pb-2.5 overflow-x-auto"
        >
          {links.map((lk) => {
            const active = location.pathname.startsWith(lk.to);
            return (
              <Link
                key={lk.to}
                to={lk.to}
                className="px-3 py-1 text-xs font-medium trail-pill whitespace-nowrap"
                style={{
                  backgroundColor: active ? "var(--primary)" : "var(--sage)",
                  color: active ? "var(--primary-fg)" : "var(--text)",
                }}
              >
                {lk.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
