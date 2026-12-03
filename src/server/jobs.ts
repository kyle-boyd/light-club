import { expireStalePending } from "./invitations";
import { sendReplacementLinkEmail } from "./email/send";

/**
 * Daily: release invitations pending past the cooldown and email each inviter
 * the fresh link for that slot. Safe to run more than once; a second run finds nothing.
 */
export async function runExpiryJob(at: Date = new Date()) {
  const replaced = await expireStalePending(at);
  let emailed = 0;
  for (const r of replaced) {
    const res = await sendReplacementLinkEmail(r.inviterEmail, r.inviterName, r.link, r.inviterMemberId);
    if (res.ok) emailed++;
  }
  return { released: replaced.length, emailed, failed: replaced.length - emailed };
}
