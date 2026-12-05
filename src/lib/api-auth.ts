import { NextResponse } from "next/server";
import { getSessionPayload } from "@/lib/auth";
import { getUserById } from "@/lib/db";
import type { User } from "@/lib/types";

export async function getAuthenticatedUser(): Promise<User | null> {
  const payload = await getSessionPayload();
  if (!payload) return null;
  const user = getUserById(payload.sub);
  if (!user || user.status !== "active") return null;
  return user;
}

export async function requireApiUser(): Promise<
  { user: User; errorResponse?: never } | { user?: never; errorResponse: NextResponse }
> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      errorResponse: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }
  return { user };
}

export async function requireApiAdmin(): Promise<
  { user: User; errorResponse?: never } | { user?: never; errorResponse: NextResponse }
> {
  const res = await requireApiUser();
  if (res.errorResponse) return res;
  if (res.user.role !== "admin") {
    return {
      errorResponse: NextResponse.json(
        { error: "Administrator privileges required" },
        { status: 403 }
      ),
    };
  }
  return { user: res.user };
}
