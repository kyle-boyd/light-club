/**
 * Runtime configuration. Unsettled product rules (crew sizes, cooldowns) are
 * read from the environment so they can change without a code change.
 */

function intFromEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`${name} must be a non-negative integer, got "${raw}"`);
  }
  return n;
}

export const config = {
  get appUrl() {
    return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  },
  get contactEmail() {
    return process.env.CONTACT_EMAIL ?? "hello@example.com";
  },
  /** How long a started-but-unconfirmed join holds an invitation before it is released. */
  get invitationCooldownDays() {
    return intFromEnv("INVITATION_COOLDOWN_DAYS", 14);
  },
  /** A circle becomes "active" once it has this many members. Governs formation only. */
  get circleMinMembers() {
    return intFromEnv("CIRCLE_MIN_MEMBERS", 2);
  },
  /** Hard cap on members per circle, enforced when joining. */
  get circleMaxMembers() {
    return intFromEnv("CIRCLE_MAX_MEMBERS", 6);
  },
  /** Invitations issued to each new member. */
  get invitationsPerMember() {
    return 5;
  },
};
