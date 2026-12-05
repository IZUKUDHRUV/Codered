import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/api-auth";

export async function GET() {
  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json({ user: null }, { status: 200 });
  }
  return NextResponse.json({ user });
}
