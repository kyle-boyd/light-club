import { createHash, randomBytes } from "node:crypto";
import { config } from "@/lib/config";

/**
 * Invitation and confirmation tokens: 32 random bytes (256 bits), base64url.
 * Only the SHA-256 hash is stored. A fast hash is fine here because the input
 * is random and high-entropy, not a human password.
 */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

/** Cheap shape check so obviously bad input never reaches the database. */
export function looksLikeToken(raw: unknown): raw is string {
  return typeof raw === "string" && /^[A-Za-z0-9_-]{43}$/.test(raw);
}

export function invitationUrl(raw: string): string {
  return `${config.appUrl}/join/${raw}`;
}

export function confirmationUrl(raw: string): string {
  return `${config.appUrl}/join/confirm/${raw}`;
}
