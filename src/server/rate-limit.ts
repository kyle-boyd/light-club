import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { lt, sql } from "drizzle-orm";
import { getDb } from "./db/client";
import { rateLimits } from "./db/schema";

/**
 * Per-IP limits, counted in Postgres so they hold across serverless instances.
 * IPs are hashed before storage. Windows are fixed (e.g. "this hour").
 */
export const LIMITS = {
  viewInvitation: { max: 60, windowSec: 3600 },
  startJoin: { max: 10, windowSec: 3600 },
  confirmJoin: { max: 20, windowSec: 3600 },
  adminLogin: { max: 10, windowSec: 3600 },
} as const;

export type LimitName = keyof typeof LIMITS;

export async function clientIp(): Promise<string> {
  const h = await headers();
  // Vercel sets x-forwarded-for with the real client first.
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
}

export async function hit(name: LimitName, ip: string, at: Date = new Date()): Promise<boolean> {
  const { max, windowSec } = LIMITS[name];
  const windowMs = windowSec * 1000;
  const windowStart = new Date(Math.floor(at.getTime() / windowMs) * windowMs);
  const key = createHash("sha256").update(`${name}|${ip}`).digest("hex");
  const db = getDb();
  const [row] = await db
    .insert(rateLimits)
    .values({ key, windowStart, hits: 1 })
    .onConflictDoUpdate({ target: [rateLimits.key, rateLimits.windowStart], set: { hits: sql`${rateLimits.hits} + 1` } })
    .returning({ hits: rateLimits.hits });
  // Occasionally clear out old windows so the table stays small.
  if (Math.random() < 0.01) {
    await db.delete(rateLimits).where(lt(rateLimits.windowStart, new Date(at.getTime() - 2 * 86400_000)));
  }
  return row.hits <= max;
}

/** Convenience for server code: rate-limit the current request's IP. */
export async function allow(name: LimitName): Promise<boolean> {
  return hit(name, await clientIp());
}
