/** Server-side validation of the join form. Never trust the browser's checks. */

export const NAME_MAX = 60;
export const EMAIL_MAX = 254;

export type JoinInput = { displayName: string; email: string; commitment: boolean };
export type FieldErrors = Partial<Record<"displayName" | "email" | "commitment", string>>;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Deliberately simple: one "@", something on both sides, a dot in the domain, no spaces.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateJoinInput(raw: {
  displayName?: unknown;
  email?: unknown;
  commitment?: unknown;
}): { ok: true; value: JoinInput } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const displayName = typeof raw.displayName === "string" ? raw.displayName.trim().replace(/\s+/g, " ") : "";
  const email = typeof raw.email === "string" ? raw.email.trim() : "";
  const commitment = raw.commitment === true || raw.commitment === "on" || raw.commitment === "true";

  if (!displayName) errors.displayName = "Tell us what to call you.";
  else if (displayName.length > NAME_MAX) errors.displayName = `Keep it under ${NAME_MAX} characters.`;
  // Control characters have no place in a name.
  else if (/[\u0000-\u001f\u007f]/.test(displayName)) errors.displayName = "That name has characters we can't use.";

  if (!email) errors.email = "We need an email to send your invitation links.";
  else if (email.length > EMAIL_MAX || !EMAIL_RE.test(email)) errors.email = "That doesn't look like an email address.";

  if (!commitment) errors.commitment = "Check the box to make the commitment.";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, value: { displayName, email, commitment } };
}
