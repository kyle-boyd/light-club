import { afterEach, describe, expect, it, vi } from "vitest";
import {
  confirmJoin,
  expireStalePending,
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
  it("gives a founder exactly five unique links, tied to their own circle", async () => {
    const f = await founder();
    expect(f.links).toHaveLength(5);
    expect(new Set(f.tokens).size).toBe(5);
    expect(f.links.map((l) => l.slot)).toEqual([1, 2, 3, 4, 5]);
    expect(f.links[0].url).toMatch(/^https:\/\/lightclub\.test\/join\/[A-Za-z0-9_-]{43}$/);
    const rows = await q<{ inviter_member_id: string; circle_id: string; status: string }>(
      "select inviter_member_id, circle_id, status from invitations",
    );
    expect(rows).toHaveLength(5);
    for (const r of rows) {
      expect(r.inviter_member_id).toBe(f.member.id);
      expect(r.circle_id).toBe(f.circleId);
      expect(r.status).toBe("available");
    }
  });

  it("stores only hashes, never raw tokens", async () => {
    const f = await founder();
    const dump = JSON.stringify(await q("select * from invitations"));
    for (const t of f.tokens) expect(dump).not.toContain(t);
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

  it("a successful join creates one member, two circle memberships and five new links", async () => {
    const f = await founder();
    const r = await confirmJoin(await start(f.tokens[0], "Ana", "ana@example.com"));
    if (r.status !== "joined") throw new Error(r.status);

    expect(r.joinedCircleId).toBe(f.circleId);
    expect(r.ownCircleId).not.toBe(f.circleId);
    expect(r.links).toHaveLength(5);

    const [m] = await q<{ invited_by_member_id: string; display_name: string }>(
      `select invited_by_member_id, display_name from members where id = '${r.member.id}'`,
    );
    expect(m).toEqual({ invited_by_member_id: f.member.id, display_name: "Ana" });

    const memberships = await q<{ circle_id: string }>(
      `select circle_id from circle_memberships where member_id = '${r.member.id}' and status = 'active'`,
    );
    expect(memberships.map((x) => x.circle_id).sort()).toEqual([f.circleId, r.ownCircleId].sort());

    const own = await q(`select * from invitations where inviter_member_id = '${r.member.id}'`);
    expect(own).toHaveLength(5);
  });

  it("activates a circle at the minimum size, and a formed circle doesn't dissolve", async () => {
    const f = await founder();
    let [c] = await q<{ status: string }>(`select status from circles where id = '${f.circleId}'`);
    expect(c.status).toBe("forming");

    const r = await confirmJoin(await start(f.tokens[0], "Ana", "ana@example.com"));
    if (r.status !== "joined") throw new Error(r.status);
    [c] = await q<{ status: string }>(`select status from circles where id = '${f.circleId}'`);
    expect(c.status).toBe("active");

    await q(`update circle_memberships set status = 'left' where member_id = '${r.member.id}' and circle_id = '${f.circleId}'`);
    [c] = await q<{ status: string }>(`select status from circles where id = '${f.circleId}'`);
    expect(c.status).toBe("active");
  });

  it("there is no leader role: the inviter gets no special membership", async () => {
    const cols = await q<{ column_name: string }>(
      "select column_name from information_schema.columns where table_name = 'circle_memberships'",
    );
    expect(cols.map((c) => c.column_name)).not.toContain("role");
  });

  it("a failure partway through leaves nothing half-done", async () => {
    const f = await founder();
    const confirm = await start(f.tokens[0], "Ana", "ana@example.com");
    // Make the very last step (starting Ana's own circle) fail.
    await q(`create or replace function lc_fail() returns trigger language plpgsql as $$
      begin raise exception 'simulated failure'; end $$;`);
    await q(`create trigger lc_fail before insert on circles for each row execute function lc_fail();`);
    try {
      await expect(confirmJoin(confirm)).rejects.toThrow();
    } finally {
      await q("drop trigger lc_fail on circles; drop function lc_fail();");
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

  it("the last seat in a circle can't be taken twice", async () => {
    // Races are timing-dependent, so run several independent rounds.
    for (let round = 0; round < 8; round++) {
      const f = await founder(`F${round}`, `f${round}@example.com`);
      await q(`update circles set max_members = 2 where id = '${f.circleId}'`);
      const a = await start(f.tokens[0], "Ana", `ana${round}@example.com`);
      const b = await start(f.tokens[1], "Ben", `ben${round}@example.com`);
      const results = await Promise.all([confirmJoin(a), confirmJoin(b)]);
      expect(results.map((r) => r.status).sort()).toEqual(["full", "joined"]);
      const [{ n }] = await q<{ n: number }>(
        `select count(*)::int as n from circle_memberships where circle_id = '${f.circleId}' and status = 'active'`,
      );
      expect(n).toBe(2);
      // The loser's invitation is released, not burned, and now reads as full.
      const loser = results[0].status === "full" ? f.tokens[0] : f.tokens[1];
      expect(await inspectInvitation(loser)).toEqual({ state: "full" });
    }
  });

  it("a full circle refuses new joins up front", async () => {
    const f = await founder();
    await q(`update circles set max_members = 1 where id = '${f.circleId}'`);
    expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "full" });
    expect((await startJoin(f.tokens[0], form("Ana", "ana@example.com"))).status).toBe("full");
  });

  it("the same email confirming two different invitations at once gets in only once", async () => {
    const f = await founder();
    const a = await start(f.tokens[0], "Ana", "ana@example.com");
    const b = await start(f.tokens[1], "Ana", "ana@example.com");
    const results = await Promise.all([confirmJoin(a), confirmJoin(b)]);
    expect(results.map((r) => r.status).sort()).toEqual(["email_taken", "joined"]);
    expect(await q("select id from members where email_normalized = 'ana@example.com'")).toHaveLength(1);
  });

  it("the database refuses a duplicate active membership", async () => {
    const f = await founder();
    await expect(
      q(`insert into circle_memberships (circle_id, member_id) values ('${f.circleId}', '${f.member.id}')`),
    ).rejects.toThrow();
  });
});

describe("operations", () => {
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
