import { NextResponse } from "next/server";
import { isHttpsRequest, setSessionCookie, verifyPassword } from "@/lib/auth";
import { getDb, getUserByEmail, recordAudit } from "@/lib/db";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const identifier = String(body.identifier ?? body.email ?? "").trim();
    const password = String(body.password ?? "");

    if (!identifier || !password) {
      return NextResponse.json(
        { error: "Username/email and password are required." },
        { status: 400 }
      );
    }

    const found = getUserByEmail(identifier);
    if (!found || !verifyPassword(password, found.passwordHash)) {
      return NextResponse.json(
        { error: "Invalid username/email or password." },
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
    await setSessionCookie(found.user.id, found.user.role, isHttpsRequest(req));
    recordAudit(
      found.user.id,
      found.user.name,
      "SIGN_IN",
      "user",
      found.user.id,
      `Signed in as ${found.user.role}`
    );

    return NextResponse.json({
      user: { ...found.user, lastLoginAt: now },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Unable to process login." }, { status: 500 });
  }
}
