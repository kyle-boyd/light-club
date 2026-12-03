import { afterEach, describe, expect, it, vi } from "vitest";
import { adminConfigured, passwordMatches } from "@/server/admin-auth";

afterEach(() => vi.unstubAllEnvs());

describe("admin password", () => {
  it("is off unless a password of 12+ characters is set", () => {
    vi.stubEnv("ADMIN_PASSWORD", "");
    expect(adminConfigured()).toBe(false);
    expect(passwordMatches("")).toBe(false);
    vi.stubEnv("ADMIN_PASSWORD", "short");
    expect(adminConfigured()).toBe(false);
    expect(passwordMatches("short")).toBe(false);
  });

  it("matches only the exact password", () => {
    vi.stubEnv("ADMIN_PASSWORD", "correct-horse-battery");
    expect(adminConfigured()).toBe(true);
    expect(passwordMatches("correct-horse-battery")).toBe(true);
    expect(passwordMatches("correct-horse-batter")).toBe(false);
    expect(passwordMatches("Correct-horse-battery")).toBe(false);
    expect(passwordMatches("")).toBe(false);
  });
});
