import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { getDb, getUserByEmail, getUserById, recordAudit } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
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

    if (getUserByEmail(email)) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const db = getDb();
    const id = `usr-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO users (id, email, name, password_hash, role, team, track, status, weekly_hours, workload_level, experience_level, created_at, last_login_at)
      VALUES (?, ?, ?, ?, 'engineer', ?, ?, 'active', ?, 'normal', 'novice', ?, ?)
    `).run(id, email, name, hashPassword(password), team, track, weeklyHours, now, now);

    const user = getUserById(id)!;
    await setSessionCookie(user.id, user.role);
    recordAudit(user.id, user.name, "SELF_REGISTER", "user", user.id, `Registered new engineer account (${track})`);

    return NextResponse.json({ user }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Registration failed." }, { status: 500 });
  }
}
