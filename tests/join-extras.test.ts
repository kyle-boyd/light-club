import { describe, expect, it } from "vitest";
import { confirmJoin, inspectConfirmation } from "@/server/invitations";
import { hit, LIMITS } from "@/server/rate-limit";
import { generateToken } from "@/server/tokens";
import { founder, start } from "./helpers";

describe("confirmation link check (read-only)", () => {
  it("reports ready, then already confirmed, without changing anything itself", async () => {
    const f = await founder();
    const c = await start(f.tokens[0], "Ana", "ana@example.com");
    expect(await inspectConfirmation(c)).toEqual({ state: "ready", displayName: "Ana" });
    expect(await inspectConfirmation(c)).toEqual({ state: "ready", displayName: "Ana" });
    expect((await confirmJoin(c)).status).toBe("joined");
    expect(await inspectConfirmation(c)).toEqual({ state: "already_confirmed" });
    expect(await inspectConfirmation(generateToken())).toEqual({ state: "invalid" });
    expect(await inspectConfirmation("nope")).toEqual({ state: "invalid" });
  });
});

describe("rate limiting", () => {
  it("allows up to the limit per IP per window, then refuses", async () => {
    const at = new Date("2026-01-01T10:15:00Z");
    const { max } = LIMITS.startJoin;
    for (let i = 0; i < max; i++) expect(await hit("startJoin", "203.0.113.9", at)).toBe(true);
    expect(await hit("startJoin", "203.0.113.9", at)).toBe(false);
    // A different IP and a different action have their own counters.
    expect(await hit("startJoin", "203.0.113.10", at)).toBe(true);
    expect(await hit("confirmJoin", "203.0.113.9", at)).toBe(true);
    // The next window starts fresh.
    expect(await hit("startJoin", "203.0.113.9", new Date("2026-01-01T11:00:00Z"))).toBe(true);
  });

  it("stores hashed keys, not IPs", async () => {
    await hit("startJoin", "198.51.100.7");
    const { q } = await import("./helpers");
    const rows = await q<{ key: string }>("select key from rate_limits");
    expect(JSON.stringify(rows)).not.toContain("198.51.100.7");
  });
});
