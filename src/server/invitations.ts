/**
 * Invitation and join rules. Everything that decides who can join, and how,
 * lives here, server-side. Pages and routes only call these functions.
 *
 * The join takes two steps:
 *   1. startJoin: the visitor submits name, email and the commitment. The invitation
 *      becomes "pending" and a confirmation link is emailed. No member exists yet.
 *   2. confirmJoin: the visitor clicks the emailed link. In one transaction we create
 *      the member, add them to the inviter's circle, consume the invitation, start the
 *      member's own circle and issue their five invitation links.
 *
 * Opening an invitation link (inspectInvitation) never changes anything.
 * A pending invitation that isn't confirmed within the cooldown is expired by
 * expireStalePending, which issues the inviter a fresh replacement link.
 *
 * Raw tokens are only ever returned to the caller (to show or email once); the
 * database stores hashes.
 */
import { and, count, eq, inArray, lt } from "drizzle-orm";
import { config } from "@/lib/config";
import { getDb, type Tx } from "./db/client";
import {
  circleMemberships,
  circles,
  invitations,
  joinRequests,
  members,
  type Invitation,
  type Member,
} from "./db/schema";
import { confirmationUrl, generateToken, hashToken, invitationUrl, looksLikeToken } from "./tokens";
import { normalizeEmail, validateJoinInput, type FieldErrors } from "./validation";

export type IssuedLink = { slot: number; url: string };

const DAY_MS = 24 * 60 * 60 * 1000;
const now = () => new Date();

function isUniqueViolation(err: unknown, constraint?: string): boolean {
  // postgres.js puts the code on the error itself; Drizzle wraps it in `cause`.
  const e = (err as { cause?: unknown })?.cause ?? err;
  const pg = e as { code?: string; constraint_name?: string };
  return pg?.code === "23505" && (!constraint || pg.constraint_name === constraint);
}

async function activeMemberCount(tx: Tx, circleId: string): Promise<number> {
  const [row] = await tx
    .select({ n: count() })
    .from(circleMemberships)
    .where(and(eq(circleMemberships.circleId, circleId), eq(circleMemberships.status, "active")));
  return row?.n ?? 0;
}

/** Lock the circle row so concurrent joins for the last seat are serialised. */
async function lockCircle(tx: Tx, circleId: string) {
  const [circle] = await tx.select().from(circles).where(eq(circles.id, circleId)).for("update");
  return circle;
}

/** A pending invitation past its cooldown is treated as expired even before the sweep runs. */
function isStalePending(inv: Invitation, at: Date) {
  return inv.status === "pending" && inv.expiresAt !== null && inv.expiresAt <= at;
}

async function issueInvitations(
  tx: Tx,
  inviterMemberId: string,
  circleId: string,
  slots: number[],
): Promise<IssuedLink[]> {
  const issued = slots.map((slot) => ({ slot, raw: generateToken() }));
  if (issued.length) {
    await tx.insert(invitations).values(
      issued.map(({ slot, raw }) => ({ tokenHash: hashToken(raw), inviterMemberId, circleId, slotNumber: slot })),
    );
  }
  return issued.map(({ slot, raw }) => ({ slot, url: invitationUrl(raw) }));
}

/** Start a member's own circle and give them their invitation links into it. */
async function startCircleFor(tx: Tx, member: Member): Promise<{ circleId: string; links: IssuedLink[] }> {
  const [circle] = await tx
    .insert(circles)
    .values({ createdByMemberId: member.id, maxMembers: config.circleMaxMembers })
    .returning();
  await tx.insert(circleMemberships).values({ circleId: circle.id, memberId: member.id });
  const slots = Array.from({ length: config.invitationsPerMember }, (_, i) => i + 1);
  const links = await issueInvitations(tx, member.id, circle.id, slots);
  return { circleId: circle.id, links };
}

// -----------------------------------------------------------------------------
// Opening a link (read-only)
// -----------------------------------------------------------------------------

export type InvitationState =
  | { state: "valid"; inviterName: string }
  | { state: "pending" } // someone has started joining with this link
  | { state: "used" }
  | { state: "expired" }
  | { state: "full" }
  | { state: "invalid" };

export async function inspectInvitation(rawToken: string): Promise<InvitationState> {
  if (!looksLikeToken(rawToken)) return { state: "invalid" };
  const db = getDb();
  const [row] = await db
    .select({ inv: invitations, inviterName: members.displayName, inviterStatus: members.status })
    .from(invitations)
    .innerJoin(members, eq(members.id, invitations.inviterMemberId))
    .where(eq(invitations.tokenHash, hashToken(rawToken)));
  if (!row) return { state: "invalid" };
  const { inv } = row;

  if (inv.status === "consumed") return { state: "used" };
  if (inv.status === "expired" || isStalePending(inv, now())) return { state: "expired" };
  if (inv.status === "revoked" || row.inviterStatus !== "active") return { state: "invalid" };
  if (inv.status === "pending") return { state: "pending" };

  const [{ n }] = await db
    .select({ n: count() })
    .from(circleMemberships)
    .where(and(eq(circleMemberships.circleId, inv.circleId), eq(circleMemberships.status, "active")));
  const [circle] = await db.select({ max: circles.maxMembers }).from(circles).where(eq(circles.id, inv.circleId));
  if (n >= circle.max) return { state: "full" };

  return { state: "valid", inviterName: row.inviterName };
}

// -----------------------------------------------------------------------------
// Step 1: submit the form
// -----------------------------------------------------------------------------

export type StartJoinResult =
  | {
      status: "confirmation_needed";
      joinRequestId: string;
      email: string;
      displayName: string;
      confirmUrl: string;
      resent: boolean;
    }
  | { status: "invalid_input"; errors: FieldErrors }
  | { status: "email_taken" }
  | { status: "pending" }
  | { status: "used" }
  | { status: "expired" }
  | { status: "full" }
  | { status: "invalid" };

export async function startJoin(
  rawToken: string,
  input: { displayName?: unknown; email?: unknown; commitment?: unknown },
): Promise<StartJoinResult> {
  const parsed = validateJoinInput(input);
  if (!parsed.ok) return { status: "invalid_input", errors: parsed.errors };
  if (!looksLikeToken(rawToken)) return { status: "invalid" };
  const { displayName, email } = parsed.value;
  const emailNormalized = normalizeEmail(email);

  const db = getDb();
  return db.transaction(async (tx): Promise<StartJoinResult> => {
    const [inv] = await tx
      .select()
      .from(invitations)
      .where(eq(invitations.tokenHash, hashToken(rawToken)))
      .for("update");
    if (!inv) return { status: "invalid" };
    const at = now();

    if (inv.status === "consumed") return { status: "used" };
    if (inv.status === "expired" || isStalePending(inv, at)) return { status: "expired" };
    if (inv.status === "revoked") return { status: "invalid" };

    const [existing] = await tx
      .select({ id: members.id })
      .from(members)
      .where(eq(members.emailNormalized, emailNormalized));
    if (existing) return { status: "email_taken" };

    const confirmRaw = generateToken();

    if (inv.status === "pending") {
      // Only the person who started can ask again (e.g. lost the email). Anyone else waits.
      const [open] = await tx
        .select()
        .from(joinRequests)
        .where(and(eq(joinRequests.invitationId, inv.id), eq(joinRequests.status, "open")))
        .for("update");
      if (!open || open.emailNormalized !== emailNormalized) return { status: "pending" };
      await tx.update(joinRequests).set({ status: "superseded" }).where(eq(joinRequests.id, open.id));
      // The cooldown keeps running from the first attempt; asking again doesn't extend it.
      const [req] = await tx
        .insert(joinRequests)
        .values({
          invitationId: inv.id,
          displayName,
          email,
          emailNormalized,
          confirmTokenHash: hashToken(confirmRaw),
          commitmentAcceptedAt: at,
        })
        .returning({ id: joinRequests.id });
      return {
        status: "confirmation_needed",
        joinRequestId: req.id,
        email,
        displayName,
        confirmUrl: confirmationUrl(confirmRaw),
        resent: true,
      };
    }

    // Available: check the circle still has room before reserving the link.
    const circle = await lockCircle(tx, inv.circleId);
    if ((await activeMemberCount(tx, inv.circleId)) >= circle.maxMembers) return { status: "full" };

    await tx
      .update(invitations)
      .set({
        status: "pending",
        pendingSince: at,
        expiresAt: new Date(at.getTime() + config.invitationCooldownDays * DAY_MS),
        updatedAt: at,
      })
      .where(eq(invitations.id, inv.id));
    const [req] = await tx
      .insert(joinRequests)
      .values({
        invitationId: inv.id,
        displayName,
        email,
        emailNormalized,
        confirmTokenHash: hashToken(confirmRaw),
        commitmentAcceptedAt: at,
      })
      .returning({ id: joinRequests.id });
    return {
      status: "confirmation_needed",
      joinRequestId: req.id,
      email,
      displayName,
      confirmUrl: confirmationUrl(confirmRaw),
      resent: false,
    };
  });
}

// -----------------------------------------------------------------------------
// Step 2: click the confirmation link
// -----------------------------------------------------------------------------

export type ConfirmJoinResult =
  | {
      status: "joined";
      member: { id: string; displayName: string; email: string };
      joinedCircleId: string;
      ownCircleId: string;
      links: IssuedLink[];
    }
  | { status: "already_confirmed" } // the link was used before; the links went out by email
  | { status: "email_taken" }
  | { status: "full" }
  | { status: "expired" }
  | { status: "invalid" };

export async function confirmJoin(rawConfirmToken: string): Promise<ConfirmJoinResult> {
  if (!looksLikeToken(rawConfirmToken)) return { status: "invalid" };
  const db = getDb();
  try {
    return await db.transaction(async (tx): Promise<ConfirmJoinResult> => {
      const [req] = await tx
        .select()
        .from(joinRequests)
        .where(eq(joinRequests.confirmTokenHash, hashToken(rawConfirmToken)))
        .for("update");
      if (!req) return { status: "invalid" };
      if (req.status === "confirmed") return { status: "already_confirmed" };
      if (req.status !== "open") return { status: "expired" };

      const [inv] = await tx.select().from(invitations).where(eq(invitations.id, req.invitationId)).for("update");
      const at = now();
      if (!inv || inv.status !== "pending") return { status: "expired" };
      if (isStalePending(inv, at)) return { status: "expired" };

      const release = async () => {
        await tx.update(joinRequests).set({ status: "expired" }).where(eq(joinRequests.id, req.id));
        await tx
          .update(invitations)
          .set({ status: "available", pendingSince: null, expiresAt: null, updatedAt: at })
          .where(eq(invitations.id, inv.id));
      };

      const [existing] = await tx
        .select({ id: members.id })
        .from(members)
        .where(eq(members.emailNormalized, req.emailNormalized));
      if (existing) {
        await release();
        return { status: "email_taken" };
      }

      const circle = await lockCircle(tx, inv.circleId);
      const seated = await activeMemberCount(tx, inv.circleId);
      if (seated >= circle.maxMembers) {
        await release();
        return { status: "full" };
      }

      const [member] = await tx
        .insert(members)
        .values({
          displayName: req.displayName,
          email: req.email,
          emailNormalized: req.emailNormalized,
          invitedByMemberId: inv.inviterMemberId,
          acceptedInvitationId: inv.id,
          commitmentAcceptedAt: req.commitmentAcceptedAt,
        })
        .returning();

      await tx
        .insert(circleMemberships)
        .values({ circleId: inv.circleId, memberId: member.id, sourceInvitationId: inv.id });

      // The minimum governs formation only: a circle that has formed never "un-forms".
      if (!circle.activatedAt && seated + 1 >= config.circleMinMembers) {
        await tx.update(circles).set({ status: "active", activatedAt: at }).where(eq(circles.id, circle.id));
      }

      await tx
        .update(invitations)
        .set({ status: "consumed", consumedAt: at, acceptedByMemberId: member.id, updatedAt: at })
        .where(eq(invitations.id, inv.id));
      await tx
        .update(joinRequests)
        .set({ status: "confirmed", confirmedAt: at, memberId: member.id })
        .where(eq(joinRequests.id, req.id));

      const own = await startCircleFor(tx, member);
      return {
        status: "joined",
        member: { id: member.id, displayName: member.displayName, email: member.email },
        joinedCircleId: inv.circleId,
        ownCircleId: own.circleId,
        links: own.links,
      };
    });
  } catch (err) {
    // Two different invitations confirmed for the same email at the same moment.
    if (isUniqueViolation(err, "members_email_normalized_key")) return { status: "email_taken" };
    throw err;
  }
}

/** Read-only look at a confirmation link, so the page can explain problems before the tap. */
export async function inspectConfirmation(
  rawConfirmToken: string,
): Promise<{ state: "ready"; displayName: string } | { state: "already_confirmed" | "expired" | "invalid" }> {
  if (!looksLikeToken(rawConfirmToken)) return { state: "invalid" };
  const db = getDb();
  const [row] = await db
    .select({ req: joinRequests, inv: invitations })
    .from(joinRequests)
    .innerJoin(invitations, eq(invitations.id, joinRequests.invitationId))
    .where(eq(joinRequests.confirmTokenHash, hashToken(rawConfirmToken)));
  if (!row) return { state: "invalid" };
  if (row.req.status === "confirmed") return { state: "already_confirmed" };
  if (row.req.status !== "open" || row.inv.status !== "pending" || isStalePending(row.inv, now())) {
    return { state: "expired" };
  }
  return { state: "ready", displayName: row.req.displayName };
}

// -----------------------------------------------------------------------------
// Cooldown sweep (run on a schedule)
// -----------------------------------------------------------------------------

export type ReplacedInvitation = {
  inviterMemberId: string;
  inviterEmail: string;
  inviterName: string;
  link: IssuedLink;
};

/**
 * Expire pending invitations whose cooldown has passed. Each one's slot gets a fresh
 * invitation with a new token (the old token stops working). Returns the new links so
 * the caller can send them to the inviter.
 */
export async function expireStalePending(at: Date = now()): Promise<ReplacedInvitation[]> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const stale = await tx
      .select()
      .from(invitations)
      .where(and(eq(invitations.status, "pending"), lt(invitations.expiresAt, at)))
      .for("update", { skipLocked: true });
    if (!stale.length) return [];

    const ids = stale.map((s) => s.id);
    await tx.update(invitations).set({ status: "expired", updatedAt: at }).where(inArray(invitations.id, ids));
    await tx
      .update(joinRequests)
      .set({ status: "expired" })
      .where(and(inArray(joinRequests.invitationId, ids), eq(joinRequests.status, "open")));

    const out: ReplacedInvitation[] = [];
    for (const old of stale) {
      const raw = generateToken();
      await tx.insert(invitations).values({
        tokenHash: hashToken(raw),
        inviterMemberId: old.inviterMemberId,
        circleId: old.circleId,
        slotNumber: old.slotNumber,
        replacesInvitationId: old.id,
      });
      const [inviter] = await tx.select().from(members).where(eq(members.id, old.inviterMemberId));
      out.push({
        inviterMemberId: inviter.id,
        inviterEmail: inviter.email,
        inviterName: inviter.displayName,
        link: { slot: old.slotNumber, url: invitationUrl(raw) },
      });
    }
    return out;
  });
}

// -----------------------------------------------------------------------------
// Operations
// -----------------------------------------------------------------------------

/** Create a founding member with their own circle and invitation links. No invitation needed. */
export async function createFounder(input: { displayName: string; email: string }) {
  const parsed = validateJoinInput({ ...input, commitment: true });
  if (!parsed.ok) throw new Error(`Invalid founder details: ${JSON.stringify(parsed.errors)}`);
  const db = getDb();
  return db.transaction(async (tx) => {
    const [member] = await tx
      .insert(members)
      .values({
        displayName: parsed.value.displayName,
        email: parsed.value.email,
        emailNormalized: normalizeEmail(parsed.value.email),
        commitmentAcceptedAt: now(),
      })
      .returning();
    const own = await startCircleFor(tx, member);
    return { member, circleId: own.circleId, links: own.links };
  });
}

/**
 * Replace every still-unused invitation a member holds with fresh tokens and return
 * the new links. Used to resend links (raw tokens aren't stored, so old links can't be
 * recovered) or to kill links that leaked. Pending and consumed invitations are untouched.
 */
export async function reissueAvailableInvitations(memberId: string): Promise<IssuedLink[]> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const live = await tx
      .select()
      .from(invitations)
      .where(and(eq(invitations.inviterMemberId, memberId), eq(invitations.status, "available")))
      .for("update");
    if (!live.length) return [];
    const at = now();
    await tx
      .update(invitations)
      .set({ status: "revoked", updatedAt: at })
      .where(inArray(invitations.id, live.map((i) => i.id)));
    const links: IssuedLink[] = [];
    for (const old of live) {
      const raw = generateToken();
      await tx.insert(invitations).values({
        tokenHash: hashToken(raw),
        inviterMemberId: old.inviterMemberId,
        circleId: old.circleId,
        slotNumber: old.slotNumber,
        replacesInvitationId: old.id,
      });
      links.push({ slot: old.slotNumber, url: invitationUrl(raw) });
    }
    return links.sort((a, b) => a.slot - b.slot);
  });
}

/**
 * Revoke one invitation (abuse, a leaked link). With `replace`, the same slot gets a
 * fresh invitation and its link is returned so it can be passed to the inviter.
 */
export async function revokeInvitation(
  invitationId: string,
  opts: { replace?: boolean } = {},
): Promise<{ revoked: boolean; replacement: IssuedLink | null }> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const at = now();
    const [old] = await tx
      .update(invitations)
      .set({ status: "revoked", updatedAt: at })
      .where(and(eq(invitations.id, invitationId), inArray(invitations.status, ["available", "pending"])))
      .returning();
    if (!old) return { revoked: false, replacement: null };
    await tx
      .update(joinRequests)
      .set({ status: "expired" })
      .where(and(eq(joinRequests.invitationId, invitationId), eq(joinRequests.status, "open")));
    if (!opts.replace) return { revoked: true, replacement: null };
    const raw = generateToken();
    await tx.insert(invitations).values({
      tokenHash: hashToken(raw),
      inviterMemberId: old.inviterMemberId,
      circleId: old.circleId,
      slotNumber: old.slotNumber,
      replacesInvitationId: old.id,
    });
    return { revoked: true, replacement: { slot: old.slotNumber, url: invitationUrl(raw) } };
  });
}
