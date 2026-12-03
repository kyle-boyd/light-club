import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * Admin sign-in: one password (ADMIN_PASSWORD). A signed, HttpOnly cookie keeps the
 * session for 12 hours. The signing key is derived from the password, so changing the
 * password signs everyone out. Every admin page and action calls requireAdmin().
 */
const COOKIE = "lc_admin";
const TTL_SEC = 12 * 60 * 60;

function key(): Buffer | null {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw || pw.length < 12) return null; // refuse weak or missing passwords
  return createHash("sha256").update(`light-club-admin|${pw}`).digest();
}

function sign(exp: number, k: Buffer) {
  return createHmac("sha256", k).update(String(exp)).digest("base64url");
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function adminConfigured() {
  return key() !== null;
}

export function passwordMatches(given: string): boolean {
  const pw = process.env.ADMIN_PASSWORD;
  if (!pw || !key()) return false;
  // Compare hashes so length differences don't leak through timing.
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(pw).digest();
  return timingSafeEqual(a, b);
}

export async function startSession() {
  const k = key();
  if (!k) return;
  const exp = Math.floor(Date.now() / 1000) + TTL_SEC;
  (await cookies()).set(COOKIE, `${exp}.${sign(exp, k)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/admin",
    maxAge: TTL_SEC,
  });
}

export async function endSession() {
  (await cookies()).delete({ name: COOKIE, path: "/admin" });
}

export async function isAdmin(): Promise<boolean> {
  const k = key();
  if (!k) return false;
  const raw = (await cookies()).get(COOKIE)?.value ?? "";
  const [expStr, sig] = raw.split(".");
  const exp = Number(expStr);
  if (!exp || !sig || exp < Date.now() / 1000) return false;
  return safeEqual(sig, sign(exp, k));
}

export async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("Not signed in as admin");
}
