import { NextResponse } from "next/server";
import { getSessionContext, handleApiError } from "@/lib/server/auth";
import { runExpiryAndEmergencyScheduler } from "@/lib/scheduler/expiry";

async function authorizeScheduler(req: Request): Promise<boolean> {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return true;
  }
  const session = await getSessionContext();
  return Boolean(session);
}

export async function GET(req: Request) {
  try {
    const ok = await authorizeScheduler(req);
    if (!ok) {
      return NextResponse.json({ error: "Unauthorized scheduler invocation." }, { status: 401 });
    }
    const summary = await runExpiryAndEmergencyScheduler();
    return NextResponse.json({ ok: true, summary });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  return GET(req);
}
