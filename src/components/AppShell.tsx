"use client";

import { useState } from "react";
import type { User } from "@/lib/types";
import { AdminConsole } from "./AdminConsole";
import { EngineerWorkspace } from "./EngineerWorkspace";
import { LoginPanel } from "./LoginPanel";

interface AppShellProps {
  initialUser: User | null;
}

export function AppShell({ initialUser }: AppShellProps) {
  const [user, setUser] = useState<User | null>(initialUser);
  const [adminView, setAdminView] = useState<"admin" | "learner">(
    initialUser?.role === "admin" ? "admin" : "learner"
  );

  function handleLoginSuccess(loggedInUser: User) {
    setUser(loggedInUser);
    setAdminView(loggedInUser.role === "admin" ? "admin" : "learner");
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
  }

  if (!user) {
    return <LoginPanel onSuccess={handleLoginSuccess} />;
  }

  if (user.role === "admin" && adminView === "admin") {
    return (
      <AdminConsole
        currentUser={user}
        onLogout={handleLogout}
        onSwitchToLearner={() => setAdminView("learner")}
      />
    );
  }

  return (
    <EngineerWorkspace
      initialUser={user}
      onLogout={handleLogout}
      onSwitchToAdmin={
        user.role === "admin" ? () => setAdminView("admin") : undefined
      }
    />
  );
}
