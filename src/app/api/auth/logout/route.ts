import { NextResponse } from "next/server";
import { clearSessionCookie, handleApiError, revokeCurrentSession } from "@/lib/server/auth";

export async function POST() {
  try {
    await revokeCurrentSession();
    const res = NextResponse.json({ ok: true });
    clearSessionCookie(res);
    return res;
  } catch (err) {
    return handleApiError(err);
  }
}
