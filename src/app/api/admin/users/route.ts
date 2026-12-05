import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/api-auth";
import { hashPassword } from "@/lib/auth";
import { getDb, getUserByEmail, getUserById, recordAudit } from "@/lib/db";
import type { UserRole } from "@/lib/types";

export async function POST(req: Request) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const username = String(body.username ?? email.split("@")[0] ?? "").trim();
    const password = String(body.password ?? "Engineer!2026");
    const role: UserRole = body.role === "admin" ? "admin" : "engineer";
    const team = String(body.team ?? "Core Engineering").trim();
    const track = String(body.track ?? "Backend Systems").trim();
    const weeklyHours = Math.max(1, Math.min(35, Number(body.weeklyHours ?? 6)));

    if (!name || !email || password.length < 8) {
      return NextResponse.json(
        { error: "Name, email, and password (8+ chars) are required." },
        { status: 400 }
      );
    }

    if (getUserByEmail(email)) {
      return NextResponse.json({ error: "Email already exists." }, { status: 409 });
    }

    const db = getDb();
    const id = `usr-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO users (id, username, email, name, password_hash, role, team, track, status, weekly_hours, initial_ramp_weeks, initial_weekly_hours, ongoing_weekly_hours, workload_level, experience_level, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, 3, ?, 3, 'normal', 'novice', ?)
    `).run(id, username, email, name, hashPassword(password), role, team, track, weeklyHours, weeklyHours, now);

    const created = getUserById(id)!;
    recordAudit(auth.user.id, auth.user.name, "CREATE_USER", "user", id, `Created ${role} account for ${email}`);
    return NextResponse.json({ user: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Failed to create user." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const auth = await requireApiAdmin();
  if (auth.errorResponse) return auth.errorResponse;

  try {
    const body = await req.json();
    const userId = String(body.userId ?? "").trim();
    const existing = getUserById(userId);
    if (!existing) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    // Prevent disabling or demoting self accidentally
    if (existing.id === auth.user.id && (body.status === "disabled" || body.role === "engineer")) {
      return NextResponse.json(
        { error: "You cannot demote or disable your own active admin session." },
        { status: 400 }
      );
    }

    const role: UserRole = body.role === "admin" ? "admin" : body.role === "engineer" ? "engineer" : existing.role;
    const status = body.status === "disabled" ? "disabled" : body.status === "active" ? "active" : existing.status;
    const team = typeof body.team === "string" && body.team.trim() ? body.team.trim() : existing.team;
    const track = typeof body.track === "string" && body.track.trim() ? body.track.trim() : existing.track;
    const weeklyHours =
      body.weeklyHours !== undefined ? Math.max(1, Math.min(35, Number(body.weeklyHours))) : existing.weeklyHours;

    const db = getDb();
    db.prepare(`
      UPDATE users SET role = ?, status = ?, team = ?, track = ?, weekly_hours = ? WHERE id = ?
    `).run(role, status, team, track, weeklyHours, userId);

    if (typeof body.newPassword === "string" && body.newPassword.length >= 8) {
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(
        hashPassword(body.newPassword),
        userId
      );
    }

    const updated = getUserById(userId)!;
    recordAudit(
      auth.user.id,
      auth.user.name,
      "UPDATE_USER",
      "user",
      userId,
      `Updated ${updated.email} (role=${updated.role}, status=${updated.status}, track=${updated.track})`
    );
    return NextResponse.json({ user: updated });
  } catch {
    return NextResponse.json({ error: "Failed to update user." }, { status: 500 });
  }
}
