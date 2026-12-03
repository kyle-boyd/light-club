/**
 * Operator tools (run from scripts/admin.ts). Not exposed on the website.
 */
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb } from "./db/client";
import { circleMemberships, circles, emailEvents, invitations, joinRequests, members } from "./db/schema";
import { reissueAvailableInvitations, revokeInvitation } from "./invitations";
import { sendReissuedLinksEmail, sendReplacementLinkEmail } from "./email/send";
import { normalizeEmail } from "./validation";

async function memberByEmail(email: string) {
  const [m] = await getDb().select().from(members).where(eq(members.emailNormalized, normalizeEmail(email)));
  return m ?? null;
}

/** Everything an operator needs to answer "what's going on with this person?" */
export async function findMember(email: string) {
  const db = getDb();
  const m = await memberByEmail(email);
  if (!m) return null;
  const [inviter] = m.invitedByMemberId
    ? await db.select().from(members).where(eq(members.id, m.invitedByMemberId))
    : [null];
  const memberships = await db
    .select({
      circleId: circles.id,
      circleStatus: circles.status,
      startedByThem: sql<boolean>`${circles.createdByMemberId} = ${m.id}`,
      membershipStatus: circleMemberships.status,
      joinedAt: circleMemberships.joinedAt,
      members: sql<number>`(select count(*)::int from circle_memberships cm where cm.circle_id = ${circles.id} and cm.status = 'active')`,
    })
    .from(circleMemberships)
    .innerJoin(circles, eq(circles.id, circleMemberships.circleId))
    .where(eq(circleMemberships.memberId, m.id));
  const invs = await db
    .select({
      id: invitations.id,
      slot: invitations.slotNumber,
      status: invitations.status,
      pendingSince: invitations.pendingSince,
      expiresAt: invitations.expiresAt,
      acceptedBy: members.displayName,
    })
    .from(invitations)
    .leftJoin(members, eq(members.id, invitations.acceptedByMemberId))
    .where(eq(invitations.inviterMemberId, m.id))
    .orderBy(invitations.slotNumber, desc(invitations.createdAt));
  const emails = await db
    .select({ type: emailEvents.type, status: emailEvents.status, error: emailEvents.error, at: emailEvents.createdAt })
    .from(emailEvents)
    .where(eq(emailEvents.memberId, m.id))
    .orderBy(desc(emailEvents.createdAt))
    .limit(10);
  return {
    member: { id: m.id, name: m.displayName, email: m.email, status: m.status, joined: m.createdAt },
    invitedBy: inviter ? { name: inviter.displayName, email: inviter.email } : null,
    memberships,
    invitations: invs,
    recentEmails: emails,
  };
}

/** Replace a member's unused links and email them the new ones (old unused links stop working). */
export async function resendLinks(email: string) {
  const m = await memberByEmail(email);
  if (!m) return { found: false as const };
  const links = await reissueAvailableInvitations(m.id);
  if (!links.length) return { found: true as const, links, emailed: false };
  const sent = await sendReissuedLinksEmail(m.email, m.displayName, links, m.id);
  return { found: true as const, links, emailed: sent.ok };
}

/** Turn off one link. With replace, the slot gets a new link, optionally emailed to the inviter. */
export async function revoke(invitationId: string, opts: { replace?: boolean; email?: boolean }) {
  const r = await revokeInvitation(invitationId, { replace: opts.replace });
  if (r.replacement && opts.email) {
    const [inv] = await getDb()
      .select({ inviter: members })
      .from(invitations)
      .innerJoin(members, eq(members.id, invitations.inviterMemberId))
      .where(eq(invitations.id, invitationId));
    await sendReplacementLinkEmail(inv.inviter.email, inv.inviter.displayName, r.replacement, inv.inviter.id);
  }
  return r;
}

/** Deactivate a member: their unused and in-progress links stop working. Their history stays. */
export async function deactivate(email: string) {
  const db = getDb();
  const m = await memberByEmail(email);
  if (!m) return { found: false };
  await db.transaction(async (tx) => {
    await tx.update(members).set({ status: "manually_deactivated", updatedAt: new Date() }).where(eq(members.id, m.id));
    const live = await tx
      .update(invitations)
      .set({ status: "revoked", updatedAt: new Date() })
      .where(and(eq(invitations.inviterMemberId, m.id), inArray(invitations.status, ["available", "pending"])))
      .returning({ id: invitations.id });
    if (live.length) {
      await tx
        .update(joinRequests)
        .set({ status: "expired" })
        .where(and(inArray(joinRequests.invitationId, live.map((l) => l.id)), eq(joinRequests.status, "open")));
    }
  });
  return { found: true };
}

/**
 * Honour a deletion request: deactivate, then remove personal details. The row stays (anonymised)
 * so circle sizes and invitation history remain consistent.
 */
export async function forget(email: string) {
  const db = getDb();
  const m = await memberByEmail(email);
  if (!m) return { found: false };
  await deactivate(email);
  const placeholder = `deleted-${m.id}@invalid`;
  await db.transaction(async (tx) => {
    await tx
      .update(members)
      .set({ displayName: "Former member", email: placeholder, emailNormalized: placeholder, updatedAt: new Date() })
      .where(eq(members.id, m.id));
    await tx
      .update(circleMemberships)
      .set({ status: "removed" })
      .where(and(eq(circleMemberships.memberId, m.id), eq(circleMemberships.status, "active")));
    await tx
      .update(joinRequests)
      .set({ displayName: "Former member", email: placeholder, emailNormalized: placeholder })
      .where(eq(joinRequests.memberId, m.id));
    await tx.update(emailEvents).set({ toEmail: placeholder }).where(eq(emailEvents.memberId, m.id));
  });
  return { found: true };
}

export async function recentEmailFailures(days = 7) {
  return getDb()
    .select({ type: emailEvents.type, to: emailEvents.toEmail, error: emailEvents.error, at: emailEvents.createdAt })
    .from(emailEvents)
    .where(and(eq(emailEvents.status, "failed"), gte(emailEvents.createdAt, new Date(Date.now() - days * 86400_000))))
    .orderBy(desc(emailEvents.createdAt));
}

/** Headline numbers for the admin page. */
export async function overview() {
  const [row] = (await getDb().execute(sql`
    select
      (select count(*)::int from members where status = 'active') as members,
      (select count(*)::int from circles where status = 'active') as active_circles,
      (select count(*)::int from circles where status = 'forming') as forming_circles,
      (select count(*)::int from invitations where status = 'pending') as pending_invitations,
      (select count(*)::int from email_events where status = 'failed' and created_at > now() - interval '7 days') as failed_emails_7d
  `)) as unknown as Array<Record<string, number>>;
  return row;
}
