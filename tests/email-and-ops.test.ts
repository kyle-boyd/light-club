import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmJoin, inspectInvitation } from "@/server/invitations";
import { confirmationEmail, escapeHtml, replacementLinkEmail, welcomeEmail } from "@/server/email/templates";
import { resetTransportForTests, sendWelcomeEmail } from "@/server/email/send";
import { runExpiryJob } from "@/server/jobs";
import { deactivate, findMember, forget, giveMoreLinks, resendLinks } from "@/server/admin";
import { GET as cron } from "@/app/api/cron/expire-invitations/route";
import { founder, q, start, tokenOf } from "./helpers";

const DAY = 24 * 60 * 60 * 1000;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  resetTransportForTests();
});

describe("email content", () => {
  const links = [1, 2, 3, 4, 5].map((slot) => ({ slot, url: `https://lightclub.test/join/token${slot}` }));

  it("the welcome email has the commitment, Fridays, all five links, and a save-this note, in text and HTML", () => {
    const m = welcomeEmail("Ana", links);
    expect(m.subject).toBe("You're in. Welcome to Light Club.");
    for (const body of [m.text, m.html]) {
      expect(body).toContain("physical Bible");
      expect(body).toContain("Friday");
      for (const l of links) expect(body).toContain(l.url);
      expect(body).toMatch(/Save this email/);
    }
  });

  it("labels each link and shows the address in full", () => {
    const m = welcomeEmail("Ana", links);
    expect(m.text).toContain("Invitation 3: https://lightclub.test/join/token3");
    expect(m.html).toContain("Invitation 3");
    expect(m.html).toContain(">https://lightclub.test/join/token3</a>");
  });

  it("escapes names in HTML", () => {
    const m = welcomeEmail(`<script>alert("x")</script>`, links);
    expect(m.html).not.toContain("<script>");
    expect(m.html).toContain("&lt;script&gt;");
    expect(confirmationEmail(`"><img src=x>`, "https://lightclub.test/join/confirm/x").html).not.toContain("<img src=x>");
    expect(escapeHtml(`a&b<'">`)).toBe("a&amp;b&lt;&#39;&quot;&gt;");
  });

  it("the replacement email names the slot and the cooldown", () => {
    const m = replacementLinkEmail("Kyle", { slot: 3, url: "https://lightclub.test/join/new" });
    expect(m.text).toContain("invitation 3");
    expect(m.text).toContain("14 days");
    expect(m.text).toContain("https://lightclub.test/join/new");
  });
});

describe("sending and logging", () => {
  it("records sent emails without storing the links", async () => {
    const f = await founder();
    await sendWelcomeEmail("founder@example.com", "Founder", f.links, f.member.id);
    const rows = await q<{ type: string; status: string }>("select type, status from email_events");
    expect(rows).toEqual([{ type: "welcome", status: "sent" }]);
    expect(JSON.stringify(await q("select * from email_events"))).not.toContain(f.tokens[0]);
  });

  it("a failed welcome email doesn't undo the join and is recorded for an admin", async () => {
    vi.stubEnv("EMAIL_TRANSPORT", "");
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", "1"); // nothing listens here: connection refused
    resetTransportForTests();
    const f = await founder();
    const r = await confirmJoin(await start(f.tokens[0], "Ana", "ana@example.com"));
    if (r.status !== "joined") throw new Error(r.status);
    const sent = await sendWelcomeEmail(r.member.email, r.member.displayName, r.links, r.member.id);
    expect(sent.ok).toBe(false);
    expect(await q("select id from members where email_normalized = 'ana@example.com'")).toHaveLength(1);
    const [ev] = await q<{ status: string; error: string }>("select status, error from email_events");
    expect(ev.status).toBe("failed");
    expect(ev.error).toBeTruthy();
  });
});

describe("daily expiry job", () => {
  it("releases stale pending invitations and emails the inviter a fresh link, once", async () => {
    const f = await founder();
    await start(f.tokens[0], "Ana", "ana@example.com");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 15 * DAY);
    expect(await runExpiryJob(new Date())).toEqual({ released: 1, emailed: 1, failed: 0 });
    expect(await runExpiryJob(new Date())).toEqual({ released: 0, emailed: 0, failed: 0 });
    const ev = await q<{ type: string; to_email: string }>("select type, to_email from email_events");
    expect(ev).toEqual([{ type: "replacement_link", to_email: "founder@example.com" }]);
  });

  it("the cron endpoint refuses callers without the secret", async () => {
    vi.stubEnv("CRON_SECRET", "s3cret-value");
    const call = (auth?: string) =>
      cron(new Request("https://lightclub.test/api/cron/expire-invitations", { headers: auth ? { authorization: auth } : {} }));
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    const ok = await call("Bearer s3cret-value");
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ released: 0, emailed: 0, failed: 0 });
  });

  it("the cron endpoint does nothing if no secret is configured", async () => {
    vi.stubEnv("CRON_SECRET", "");
    const res = await cron(new Request("https://lightclub.test/api/cron/expire-invitations"));
    expect(res.status).toBe(503);
  });
});

describe("admin tools", () => {
  it("find shows who invited them, who they invited, and invitation statuses", async () => {
    const f = await founder();
    const r = await confirmJoin(await start(f.tokens[0], "Ana", "ana@example.com"));
    if (r.status !== "joined") throw new Error(r.status);
    const info = await findMember("ANA@example.com");
    expect(info?.invitedBy).toEqual({ name: "Founder", email: "founder@example.com" });
    expect(info?.invited).toEqual([]);
    expect(info?.invitations.filter((i) => i.status === "available")).toHaveLength(5);
    const fi = await findMember("founder@example.com");
    expect(fi?.invitations.find((i) => i.slot === 1)?.acceptedBy).toBe("Ana");
    expect(fi?.invited.map((p) => p.name)).toEqual(["Ana"]);
  });

  it("resend-links issues new links, emails them, and kills the old ones", async () => {
    const f = await founder();
    const r = await resendLinks("founder@example.com");
    expect(r.found && r.links).toHaveLength(5);
    expect(r.found && r.emailed).toBe(true);
    expect(await inspectInvitation(f.tokens[0])).toEqual({ state: "invalid" });
    if (r.found) expect((await inspectInvitation(tokenOf(r.links[0].url))).state).toBe("valid");
  });

  it("give-links adds five links, emails them, and keeps the old ones working", async () => {
    const f = await founder();
    const r = await giveMoreLinks("founder@example.com");
    expect(r.found && r.links.map((l) => l.slot)).toEqual([6, 7, 8, 9, 10]);
    expect(r.found && r.emailed).toBe(true);
    expect((await inspectInvitation(f.tokens[0])).state).toBe("valid");
    const [ev] = await q<{ type: string }>("select type from email_events");
    expect(ev.type).toBe("extra_links");
  });

  it("the extra-links email says the earlier links still work", () => {
    const m = welcomeEmail("Kyle", [{ slot: 6, url: "https://lightclub.test/join/x" }], { kind: "extra" });
    expect(m.subject).toBe("1 more Light Club invitation links");
    expect(m.text).toContain("Your earlier links still work");
  });

  it("deactivating a member turns off their links", async () => {
    const f = await founder();
    await deactivate("founder@example.com");
    expect(await inspectInvitation(f.tokens[1])).toEqual({ state: "invalid" });
  });

  it("forget anonymises personal details and frees nothing that could be reused", async () => {
    const f = await founder();
    const r = await confirmJoin(await start(f.tokens[0], "Ana", "ana@example.com"));
    if (r.status !== "joined") throw new Error(r.status);
    await forget("ana@example.com");
    const dump = JSON.stringify(await q("select * from members")) + JSON.stringify(await q("select * from join_requests"));
    expect(dump).not.toContain("ana@example.com");
    expect(dump).not.toContain('"Ana"');
    expect(await findMember("ana@example.com")).toBeNull();
    expect(await inspectInvitation(tokenOf(r.links[0].url))).toEqual({ state: "invalid" });
  });
});
