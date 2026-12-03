import { afterEach, describe, expect, it, vi } from "vitest";
import {
  confirmJoin,
  expireStalePending,
  grantMoreInvitations,
  inspectInvitation,
  reissueAvailableInvitations,
  revokeInvitation,
  startJoin,
} from "@/server/invitations";
import { generateToken } from "@/server/tokens";
import { form, founder, q, start, tokenOf } from "./helpers";

const DAY = 24 * 60 * 60 * 1000;

afterEach(() => {
  vi.useRealTimers();
});

describe("issuing invitations", () => {
  it("gives a founder exactly five unique links", async () => {
    const f = await founder();
    expect(f.links).toHaveLength(5);
    expect(new Set(f.tokens).size).toBe(5);
    expect(f.links.map((l) => l.slot)).toEqual([1, 2, 3, 4, 5]);
    expect(f.links[0].url).toMatch(/^https:\/\/lightclub\.test\/i\/[23456789a-hjkmnp-z]{14}$/);
    const rows = await q<{ inviter_member_id: string; circle_id: string | null; status: string }>(
      "select inviter_member_id, circle_id, status from invitations",
    );
    expect(rows).toHaveLength(5);
    for (const r of rows) {
      expect(r.inviter_member_id).toBe(f.member.id);
      expect(r.circle_id).toBeNull();
      expect(r.status).toBe("available");
    }
    // Circles aren't modelled any more.
    expect(await q("select id from circles")).toHaveLength(0);
  });

  it("stores only hashes, never raw tokens", async () => {
    const f = await founder();
    const dump = JSON.stringify(await q("select * from invitations"));
    for (const t of f.tokens) expect(dump).not.toContain(t);
  });
});

describe("short links", () => {
  it("new codes are 14 characters with no look-alikes, and unique", async () => {
    const f = await founder();
    for (const t of f.tokens) {
      expect(t).toHaveLength(14);
      expect(t).not.toMatch(/[01ilo]|[A-Z]/);
    }
  });

  it("long-form links issued before short codes still work", async () => {
    const f = await founder();
    const old = generateToken();
    const { hashToken } = await import("@/server/tokens");
    await q(
      `insert into invitations (token_hash, inviter_member_id, slot_number) values ('${hashToken(old)}', '${f.member.id}', 6)`,
    );
    expect(await inspectInvitation(old)).toEqual({ state: "valid", inviterName: "Founder" });
    const r = await confirmJoin(await start(old, "Ana", "ana@example.com"));
    expect(r.status).toBe("joined");
  });
});

describe("invitation lifecycle", () => {
  it("a valid unused invitation can be used once", async () => {
    const f = await founder();
    const c = await start(f.tokens[0], "Ana", "ana@example.com");
    const r = await confirmJoin(c);
    expect(r.status).toBe("joined");
    expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "used" });
    expect((await startJoin(f.tokens[0], form("Ben", "ben@example.com"))).status).toBe("used");
  });

  it("rejects invalid and malformed tokens", async () => {
    expect(await inspectInvitation(generateToken())).toEqual({ state: "invalid" });
    expect(await inspectInvitation("not-a-token")).toEqual({ state: "invalid" });
    expect(await inspectInvitation("'; drop table members; --")).toEqual({ state: "invalid" });
    expect((await startJoin(generateToken(), form("A", "a@example.com"))).status).toBe("invalid");
    expect((await confirmJoin(generateToken())).status).toBe("invalid");
  });

  it("opening a link does not reserve or consume it", async () => {
    const f = await founder();
    expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "valid", inviterName: "Founder" });
    expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "valid", inviterName: "Founder" });
    const [row] = await q<{ status: string; pending_since: Date | null }>(
      "select status, pending_since from invitations where slot_number = 1",
    );
    expect(row).toEqual({ status: "available", pending_since: null });
  });

  it("starting a join makes the invitation pending; nobody else can use it meanwhile", async () => {
    const f = await founder();
    await start(f.tokens[0], "Ana", "ana@example.com");
    expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "pending" });
    expect((await startJoin(f.tokens[0], form("Ben", "ben@example.com"))).status).toBe("pending");
    expect(await q("select id from members where email_normalized = 'ana@example.com'")).toHaveLength(0);
  });

  it("the same person can ask for a new confirmation email; the old link stops working", async () => {
    const f = await founder();
    const first = await start(f.tokens[0], "Ana", "ana@example.com");
    const again = await startJoin(f.tokens[0], form("Ana", "ANA@example.com"));
    expect(again.status).toBe("confirmation_needed");
    expect(again.status === "confirmation_needed" && again.resent).toBe(true);
    expect((await confirmJoin(first)).status).toBe("expired");
    const second = tokenOf(again.status === "confirmation_needed" ? again.confirmUrl : "");
    expect((await confirmJoin(second)).status).toBe("joined");
  });

  it("a pending invitation expires after the cooldown and its slot gets a fresh link", async () => {
    const f = await founder();
    const confirm = await start(f.tokens[0], "Ana", "ana@example.com");

    // Day 13: still pending.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 13 * DAY);
    expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "pending" });
    expect(await expireStalePending(new Date())).toHaveLength(0);

    // Day 15: expired, even before the sweep runs.
    vi.setSystemTime(Date.now() + 2 * DAY);
    expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "expired" });
    expect((await confirmJoin(confirm)).status).toBe("expired");
    expect((await startJoin(f.tokens[0], form("Ben", "ben@example.com"))).status).toBe("expired");

    const replaced = await expireStalePending(new Date());
    expect(replaced).toHaveLength(1);
    expect(replaced[0].inviterEmail).toBe("founder@example.com");
    expect(replaced[0].link.slot).toBe(1);

    const fresh = tokenOf(replaced[0].link.url);
    expect(fresh).not.toBe(f.tokens[0]);
    expect(await inspectInvitation(fresh)).toEqual({ state: "valid", inviterName: "Founder" });
    expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "expired" });
    const [{ n }] = await q<{ n: number }>(
      "select count(*)::int as n from invitations where status in ('available','pending')",
    );
    expect(n).toBe(5);
  });

  it("the cooldown is configurable", async () => {
    vi.stubEnv("INVITATION_COOLDOWN_DAYS", "3");
    try {
      const f = await founder();
      await start(f.tokens[0], "Ana", "ana@example.com");
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(Date.now() + 4 * DAY);
      expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "expired" });
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

describe("joining", () => {
  it("rejects a missing name, a bad email, and an unchecked commitment", async () => {
    const f = await founder();
    const r = await startJoin(f.tokens[0], { displayName: "  ", email: "nope", commitment: false });
    expect(r.status).toBe("invalid_input");
    if (r.status === "invalid_input") {
      expect(Object.keys(r.errors).sort()).toEqual(["commitment", "displayName", "email"]);
    }
    expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "valid", inviterName: "Founder" });
  });

  it("blocks an email that already belongs to a member (case-insensitive)", async () => {
    const f = await founder();
    const r = await startJoin(f.tokens[0], form("Someone", "  FOUNDER@Example.com "));
    expect(r.status).toBe("email_taken");
    expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "valid", inviterName: "Founder" });
  });

  it("a successful join creates one member, records who invited them, and issues five new links", async () => {
    const f = await founder();
    const r = await confirmJoin(await start(f.tokens[0], "Ana", "ana@example.com"));
    if (r.status !== "joined") throw new Error(r.status);
    expect(r.links).toHaveLength(5);
    expect(r.links.map((l) => l.slot)).toEqual([1, 2, 3, 4, 5]);

    const [m] = await q<{ invited_by_member_id: string; display_name: string }>(
      `select invited_by_member_id, display_name from members where id = '${r.member.id}'`,
    );
    expect(m).toEqual({ invited_by_member_id: f.member.id, display_name: "Ana" });
    expect(await q(`select * from invitations where inviter_member_id = '${r.member.id}'`)).toHaveLength(5);
    expect(await q("select id from circle_memberships")).toHaveLength(0);
  });

  it("there is no leader role: inviting someone grants no authority", async () => {
    const cols = await q<{ column_name: string }>(
      "select column_name from information_schema.columns where table_name = 'members'",
    );
    expect(cols.map((c) => c.column_name)).not.toContain("role");
  });

  it("a failure partway through leaves nothing half-done", async () => {
    const f = await founder();
    const confirm = await start(f.tokens[0], "Ana", "ana@example.com");
    // Make the very last step (issuing Ana's own links) fail.
    await q(`create or replace function lc_fail() returns trigger language plpgsql as $$
      begin raise exception 'simulated failure'; end $$;`);
    await q(`create trigger lc_fail before insert on invitations for each row execute function lc_fail();`);
    try {
      await expect(confirmJoin(confirm)).rejects.toThrow();
    } finally {
      await q("drop trigger lc_fail on invitations; drop function lc_fail();");
    }
    expect(await q("select id from members where email_normalized = 'ana@example.com'")).toHaveLength(0);
    const [inv] = await q<{ status: string }>("select status from invitations where slot_number = 1");
    expect(inv.status).toBe("pending");
    // And it works once the problem is gone.
    expect((await confirmJoin(confirm)).status).toBe("joined");
  });
});

describe("duplicates and races", () => {
  it("double-clicking the confirmation link creates exactly one member and one set of links", async () => {
    const f = await founder();
    const confirm = await start(f.tokens[0], "Ana", "ana@example.com");
    const results = await Promise.all([confirmJoin(confirm), confirmJoin(confirm), confirmJoin(confirm)]);
    expect(results.filter((r) => r.status === "joined")).toHaveLength(1);
    expect(results.filter((r) => r.status === "already_confirmed")).toHaveLength(2);
    expect(await q("select id from members where email_normalized = 'ana@example.com'")).toHaveLength(1);
    const [{ n }] = await q<{ n: number }>(
      "select count(*)::int as n from invitations i join members m on m.id = i.inviter_member_id where m.email_normalized = 'ana@example.com'",
    );
    expect(n).toBe(5);
  });

  it("two people submitting the same link at once: one gets it, the other is told it's pending", async () => {
    const f = await founder();
    const results = await Promise.all([
      startJoin(f.tokens[0], form("Ana", "ana@example.com")),
      startJoin(f.tokens[0], form("Ben", "ben@example.com")),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(["confirmation_needed", "pending"]);
  });

  it("the same email confirming two different invitations at once gets in only once", async () => {
    const f = await founder();
    const a = await start(f.tokens[0], "Ana", "ana@example.com");
    const b = await start(f.tokens[1], "Ana", "ana@example.com");
    const results = await Promise.all([confirmJoin(a), confirmJoin(b)]);
    expect(results.map((r) => r.status).sort()).toEqual(["email_taken", "joined"]);
    expect(await q("select id from members where email_normalized = 'ana@example.com'")).toHaveLength(1);
  });

});

describe("operations", () => {
  it("granting more links continues the slot numbers and leaves existing links working", async () => {
    const f = await founder();
    const more = await grantMoreInvitations(f.member.id);
    expect(more.map((l) => l.slot)).toEqual([6, 7, 8, 9, 10]);
    for (const l of more) expect((await inspectInvitation(tokenOf(l.url))).state).toBe("valid");
    for (const t of f.tokens) expect((await inspectInvitation(t)).state).toBe("valid");
    const three = await grantMoreInvitations(f.member.id, 3);
    expect(three.map((l) => l.slot)).toEqual([11, 12, 13]);
  });

  it("two grants at once never hand out the same slot", async () => {
    const f = await founder();
    const [a, b] = await Promise.all([grantMoreInvitations(f.member.id), grantMoreInvitations(f.member.id)]);
    const slots = [...a, ...b].map((l) => l.slot).sort((x, y) => x - y);
    expect(slots).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
  });

  it("refuses silly grant sizes and gives nothing to a deactivated member", async () => {
    const f = await founder();
    await expect(grantMoreInvitations(f.member.id, 0)).rejects.toThrow();
    await expect(grantMoreInvitations(f.member.id, 500)).rejects.toThrow();
    await q(`update members set status = 'manually_deactivated' where id = '${f.member.id}'`);
    expect(await grantMoreInvitations(f.member.id)).toEqual([]);
  });

  it("someone invited with an extra link joins normally", async () => {
    const f = await founder();
    const [extra] = await grantMoreInvitations(f.member.id, 1);
    const r = await confirmJoin(await start(tokenOf(extra.url), "Ana", "ana@example.com"));
    expect(r.status).toBe("joined");
  });

  it("reissuing links replaces unused ones and kills the old tokens", async () => {
    const f = await founder();
    await start(f.tokens[0], "Ana", "ana@example.com"); // slot 1 pending: left alone
    const fresh = await reissueAvailableInvitations(f.member.id);
    expect(fresh.map((l) => l.slot)).toEqual([2, 3, 4, 5]);
    for (const t of f.tokens.slice(1)) expect(await inspectInvitation(t)).toEqual({ state: "invalid" });
    for (const l of fresh) expect((await inspectInvitation(tokenOf(l.url))).state).toBe("valid");
    expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "pending" });
  });

  it("revoking a link can hand back a replacement for the same slot", async () => {
    const f = await founder();
    const [inv] = await q<{ id: string }>("select id from invitations where slot_number = 3");
    const r = await revokeInvitation(inv.id, { replace: true });
    expect(r.revoked).toBe(true);
    expect(r.replacement?.slot).toBe(3);
    expect(await inspectInvitation(f.tokens[2])).toEqual({ state: "invalid" });
    expect((await inspectInvitation(tokenOf(r.replacement!.url))).state).toBe("valid");
  });
});
