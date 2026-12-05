import { NextResponse } from "next/server";
import { setSessionCookie, verifyPassword } from "@/lib/auth";
import { getDb, getUserByEmail, recordAudit } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email ?? "").trim();
    const password = String(body.password ?? "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const found = getUserByEmail(email);
    if (!found || !verifyPassword(password, found.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (found.user.status !== "active") {
      return NextResponse.json(
        { error: "This account has been deactivated by an administrator." },
        { status: 403 }
      );
    }

    const db = getDb();
    const now = new Date().toISOString();
    db.prepare("UPDATE users SET last_login_at = ? WHERE id = ?").run(now, found.user.id);
    await setSessionCookie(found.user.id, found.user.role);
    recordAudit(found.user.id, found.user.name, "SIGN_IN", "user", found.user.id, `Signed in as ${found.user.role}`);

    return NextResponse.json({
      user: { ...found.user, lastLoginAt: now },
    });
  } catch {
    return NextResponse.json({ error: "Unable to process login." }, { status: 500 });
  }
}
