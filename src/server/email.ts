/**
 * Outgoing email. Phase 4 plugs in the real provider. Until then:
 * - in development, messages are printed to the server console so the flow can be tested;
 * - in production, sending reports failure, and the pages say so plainly.
 * Raw links are never logged in production.
 */
import type { IssuedLink } from "./invitations";

export type SendResult = { ok: true } | { ok: false };

const devLog = (subject: string, to: string, lines: string[]) => {
  console.log(`\n[email:dev] To: ${to}\n[email:dev] Subject: ${subject}\n${lines.map((l) => `  ${l}`).join("\n")}\n`);
};

const canDevLog = () => process.env.NODE_ENV !== "production";

export async function sendConfirmationEmail(to: string, name: string, confirmUrl: string): Promise<SendResult> {
  if (canDevLog()) {
    devLog("Confirm you're joining Light Club", to, [`Hi ${name},`, `Confirm here: ${confirmUrl}`]);
    return { ok: true };
  }
  return { ok: false };
}

export async function sendWelcomeEmail(to: string, name: string, links: IssuedLink[]): Promise<SendResult> {
  if (canDevLog()) {
    devLog("You're in. Welcome to Light Club.", to, [`Hi ${name},`, ...links.map((l) => `${l.slot}. ${l.url}`)]);
    return { ok: true };
  }
  return { ok: false };
}
