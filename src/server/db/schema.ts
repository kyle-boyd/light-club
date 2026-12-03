/**
 * Database schema.
 *
 * The site tracks invitations and who invited whom. The groups themselves ("circles")
 * are group texts people run on their own phones, which the site can't see, so it
 * doesn't model or limit them. The `circles` and `circle_memberships` tables are kept
 * only for data created before that decision; new code doesn't write to them.
 *
 * Integrity rules enforced here (not only in code):
 * - One member per normalized email.
 * - An invitation token hash is unique.
 * - At most one *live* (available or pending) invitation per inviter and slot number.
 * - At most one *open* join request per invitation.
 */
import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true });
const created = () => ts("created_at").notNull().defaultNow();
const updated = () => ts("updated_at").notNull().defaultNow();

export const memberStatus = pgEnum("member_status", ["active", "manually_deactivated"]);
export const circleStatus = pgEnum("circle_status", ["forming", "active", "archived"]);
export const membershipStatus = pgEnum("membership_status", ["active", "left", "removed"]);
export const invitationStatus = pgEnum("invitation_status", [
  "available", // can be used
  "pending", // someone has started joining with it; waiting for email confirmation
  "consumed", // used to create a member; permanent
  "expired", // pending for longer than the cooldown; replaced by a fresh invitation
  "revoked", // turned off by an administrator
]);
export const joinRequestStatus = pgEnum("join_request_status", [
  "open", // waiting for the person to click the confirmation link
  "confirmed",
  "superseded", // the same person asked again; a newer request replaced this one
  "expired",
]);

export const members = pgTable(
  "members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    displayName: text("display_name").notNull(),
    email: text("email").notNull(),
    emailNormalized: text("email_normalized").notNull(),
    invitedByMemberId: uuid("invited_by_member_id").references((): AnyPgColumn => members.id),
    acceptedInvitationId: uuid("accepted_invitation_id").references((): AnyPgColumn => invitations.id),
    commitmentAcceptedAt: ts("commitment_accepted_at").notNull(),
    status: memberStatus("status").notNull().default("active"),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [uniqueIndex("members_email_normalized_key").on(t.emailNormalized)],
);

export const circles = pgTable("circles", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name"),
  // Technical provenance only. Not a leader role.
  createdByMemberId: uuid("created_by_member_id").references((): AnyPgColumn => members.id),
  status: circleStatus("status").notNull().default("forming"),
  maxMembers: integer("max_members").notNull(),
  activatedAt: ts("activated_at"),
  createdAt: created(),
});

export const circleMemberships = pgTable(
  "circle_memberships",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    circleId: uuid("circle_id")
      .notNull()
      .references(() => circles.id),
    memberId: uuid("member_id")
      .notNull()
      .references(() => members.id),
    joinedAt: ts("joined_at").notNull().defaultNow(),
    status: membershipStatus("status").notNull().default("active"),
    sourceInvitationId: uuid("source_invitation_id").references((): AnyPgColumn => invitations.id),
  },
  (t) => [
    uniqueIndex("circle_memberships_active_key")
      .on(t.circleId, t.memberId)
      .where(sql`${t.status} = 'active'`),
    index("circle_memberships_member_idx").on(t.memberId),
  ],
);

export const invitations = pgTable(
  "invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // SHA-256 of the raw token. The raw token is never stored.
    tokenHash: text("token_hash").notNull(),
    inviterMemberId: uuid("inviter_member_id")
      .notNull()
      .references((): AnyPgColumn => members.id),
    // Legacy: set only on invitations created while circles were modelled.
    circleId: uuid("circle_id").references(() => circles.id),
    // 1, 2, 3, … per inviter. Members start with 5; an admin can grant more.
    slotNumber: integer("slot_number").notNull(),
    status: invitationStatus("status").notNull().default("available"),
    pendingSince: ts("pending_since"),
    expiresAt: ts("expires_at"),
    consumedAt: ts("consumed_at"),
    acceptedByMemberId: uuid("accepted_by_member_id").references((): AnyPgColumn => members.id),
    // Audit trail: the expired or revoked invitation this one replaced.
    replacesInvitationId: uuid("replaces_invitation_id").references((): AnyPgColumn => invitations.id),
    createdAt: created(),
    updatedAt: updated(),
  },
  (t) => [
    uniqueIndex("invitations_token_hash_key").on(t.tokenHash),
    uniqueIndex("invitations_live_slot_per_inviter_key")
      .on(t.inviterMemberId, t.slotNumber)
      .where(sql`${t.status} in ('available', 'pending')`),
    index("invitations_inviter_idx").on(t.inviterMemberId),
    index("invitations_pending_expiry_idx")
      .on(t.expiresAt)
      .where(sql`${t.status} = 'pending'`),
    check("invitations_slot_positive", sql`${t.slotNumber} >= 1`),
  ],
);

/**
 * Step one of joining: the form was submitted, a confirmation email was sent.
 * The member is only created when the confirmation link is used.
 */
export const joinRequests = pgTable(
  "join_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    invitationId: uuid("invitation_id")
      .notNull()
      .references(() => invitations.id),
    displayName: text("display_name").notNull(),
    email: text("email").notNull(),
    emailNormalized: text("email_normalized").notNull(),
    confirmTokenHash: text("confirm_token_hash").notNull(),
    commitmentAcceptedAt: ts("commitment_accepted_at").notNull(),
    status: joinRequestStatus("status").notNull().default("open"),
    confirmedAt: ts("confirmed_at"),
    memberId: uuid("member_id").references(() => members.id),
    createdAt: created(),
  },
  (t) => [
    uniqueIndex("join_requests_confirm_token_hash_key").on(t.confirmTokenHash),
    uniqueIndex("join_requests_open_per_invitation_key")
      .on(t.invitationId)
      .where(sql`${t.status} = 'open'`),
  ],
);

export type Member = typeof members.$inferSelect;
export type Circle = typeof circles.$inferSelect;
export type Invitation = typeof invitations.$inferSelect;
export type JoinRequest = typeof joinRequests.$inferSelect;

/**
 * Fixed-window request counters, keyed by a hash of (action, client IP).
 * Lives in Postgres so limits hold across serverless instances.
 */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    windowStart: ts("window_start").notNull(),
    hits: integer("hits").notNull().default(0),
  },
  (t) => [uniqueIndex("rate_limits_key_window_key").on(t.key, t.windowStart)],
);

export const emailStatus = pgEnum("email_status", ["sent", "failed"]);

/**
 * One row per email we try to send, for troubleshooting ("did my welcome email go out?").
 * Message bodies are not stored, because they contain invitation links.
 */
export const emailEvents = pgTable(
  "email_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    type: text("type").notNull(), // confirmation | welcome | welcome_reissue | replacement_link
    toEmail: text("to_email").notNull(),
    memberId: uuid("member_id").references(() => members.id),
    joinRequestId: uuid("join_request_id").references(() => joinRequests.id),
    status: emailStatus("status").notNull(),
    providerMessageId: text("provider_message_id"),
    error: text("error"),
    createdAt: created(),
  },
  (t) => [index("email_events_member_idx").on(t.memberId), index("email_events_created_idx").on(t.createdAt)],
);
