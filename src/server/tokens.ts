import { createHash, randomBytes, randomInt } from "node:crypto";
import { config } from "@/lib/config";

/**
 * Confirmation tokens (and invitation links issued before short codes): 32 random bytes (256 bits), base64url.
 * Only the SHA-256 hash is stored. A fast hash is fine here because the input
 * is random and high-entropy, not a human password.
 */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(raw: string): string {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

/**
 * Invitation codes are short, because people copy them into texts: 14 characters from
 * an alphabet with no look-alikes (no 0/o, 1/l/i, no capitals). 31^14 is about 7.6e20
 * (~69 bits); with per-IP rate limits, guessing a live code is not realistic.
 */
const INVITE_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
export const INVITE_CODE_LENGTH = 14;

export function generateInviteToken(): string {
  let out = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) out += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  return out;
}

/** Cheap shape check so obviously bad input never reaches the database. */
export function looksLikeToken(raw: unknown): raw is string {
  return typeof raw === "string" && /^[A-Za-z0-9_-]{43}$/.test(raw);
}

/** Invitation codes: the current short form, or the long form issued before it (still valid). */
export function looksLikeInviteToken(raw: unknown): raw is string {
  return typeof raw === "string" && (new RegExp(`^[${INVITE_ALPHABET}]{${INVITE_CODE_LENGTH}}$`).test(raw) || looksLikeToken(raw));
}

export function invitationUrl(raw: string): string {
  return `${config.appUrl}/i/${raw}`;
}

export function confirmationUrl(raw: string): string {
  return `${config.appUrl}/join/confirm/${raw}`;
}
