import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword, isHttpsRequest, setSessionCookie } from "@/lib/auth";
import { getDb, getUserByEmail, getUserById, recordAudit } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const username = String(body.username ?? email.split("@")[0] ?? "").trim();
    const password = String(body.password ?? "");
    const team = String(body.team ?? "Core Engineering").trim();
    const track = String(body.track ?? "Backend Systems").trim();
    const weeklyHours = Math.max(1, Math.min(30, Number(body.weeklyHours ?? 6)));

    if (!name || !email || password.length < 8) {
      return NextResponse.json(
        { error: "Name, valid email, and a password of at least 8 characters are required." },
        { status: 400 }
      );
    }

    if (getUserByEmail(email) || (username && getUserByEmail(username))) {
      return NextResponse.json(
        { error: "An account with this email or username already exists." },
        { status: 409 }
      );
    }

    const db = getDb();
    const id = `usr-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO users (id, username, email, name, password_hash, role, team, track, status, weekly_hours, initial_ramp_weeks, initial_weekly_hours, ongoing_weekly_hours, workload_level, experience_level, created_at, last_login_at)
      VALUES (?, ?, ?, ?, ?, 'engineer', ?, ?, 'active', ?, 3, ?, 3, 'normal', 'novice', ?, ?)
    `).run(id, username, email, name, hashPassword(password), team, track, weeklyHours, weeklyHours, now, now);

    const user = getUserById(id)!;
    await setSessionCookie(user.id, user.role, isHttpsRequest(req));
    recordAudit(user.id, user.name, "SELF_REGISTER", "user", user.id, `Registered new engineer account (${track})`);

    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    console.error("Register error:", err);
    return NextResponse.json({ error: "Registration failed." }, { status: 500 });
  }
}
