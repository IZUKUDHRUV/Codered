import { Navigate } from "react-router-dom";
import { useAuth } from "../AuthContext";

export function ProtectedRoute({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm" style={{ color: "var(--muted)" }}>
        Loading SkillPath...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  const allowed = Array.isArray(role) ? role : role ? [role] : null;
  if (allowed && !allowed.includes(user.role)) {
    const fallback =
      user.role === "admin"
        ? "/admin"
        : user.role === "trainer"
        ? "/trainer/upload"
        : "/learner/dashboard";
    return <Navigate to={fallback} replace />;
  }
  return children;
}
