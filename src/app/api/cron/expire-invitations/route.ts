import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runExpiryJob } from "@/server/jobs";

export const dynamic = "force-dynamic";

/** Called daily by Vercel Cron (see vercel.json). Vercel sends `Authorization: Bearer $CRON_SECRET`. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 503 });
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    return NextResponse.json(await runExpiryJob());
  } catch (err) {
    console.error("expiry job failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "job failed" }, { status: 500 });
  }
}
