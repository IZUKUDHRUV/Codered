import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./AuthContext";
import { ThemeProvider } from "./ThemeContext";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { AdminPanelPage } from "./pages/admin/AdminPanelPage";
import { UploadPage } from "./pages/trainer/UploadPage";
import { DedupReportPage } from "./pages/trainer/DedupReportPage";
import { DriftRadarPage } from "./pages/trainer/DriftRadarPage";
import { ConceptMapPage } from "./pages/trainer/ConceptMapPage";
import { InsightsPage } from "./pages/trainer/InsightsPage";
import { SetupPage } from "./pages/learner/SetupPage";
import { DashboardPage } from "./pages/learner/DashboardPage";
import { IncidentSimPage } from "./pages/learner/IncidentSimPage";
import { QuizPage } from "./pages/learner/QuizPage";
import { ReviewsPage } from "./pages/learner/ReviewsPage";

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <Navigate
      to={
        user.role === "admin"
          ? "/admin"
          : user.role === "trainer"
          ? "/trainer/upload"
          : "/learner/dashboard"
      }
      replace
    />
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route
              path="/admin"
              element={
                <ProtectedRoute role="admin">
                  <AdminPanelPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/trainer/upload"
              element={
                <ProtectedRoute role={["trainer", "admin"]}>
                  <UploadPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/trainer/dedup-report"
              element={
                <ProtectedRoute role={["trainer", "admin"]}>
                  <DedupReportPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/trainer/drift-radar"
              element={
                <ProtectedRoute role={["trainer", "admin"]}>
                  <DriftRadarPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/trainer/concept-map"
              element={
                <ProtectedRoute role={["trainer", "admin"]}>
                  <ConceptMapPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/trainer/insights"
              element={
                <ProtectedRoute role={["trainer", "admin"]}>
                  <InsightsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/learner/setup"
              element={
                <ProtectedRoute role="learner">
                  <SetupPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/learner/dashboard"
              element={
                <ProtectedRoute role="learner">
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/learner/simulator"
              element={
                <ProtectedRoute role="learner">
                  <IncidentSimPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/learner/quiz/:id"
              element={
                <ProtectedRoute role="learner">
                  <QuizPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/learner/reviews"
              element={
                <ProtectedRoute role="learner">
                  <ReviewsPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
