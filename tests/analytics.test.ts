import { describe, expect, it } from "vitest";
import { redactAnalyticsUrl } from "@/lib/analytics-redact";

const T = "z3QnJ9EjQIcdYKcNFsVcZnPJK7fsBCzHfyKmQzfuye4";

describe("analytics redaction", () => {
  it("strips tokens from invitation and confirmation addresses", () => {
    expect(redactAnalyticsUrl(`https://light.club/join/${T}`)).toBe("https://light.club/join/[token]");
    expect(redactAnalyticsUrl(`https://light.club/join/confirm/${T}`)).toBe("https://light.club/join/confirm/[token]");
    expect(redactAnalyticsUrl("https://light.club/i/k7m3p9xq2rtw4b")).toBe("https://light.club/i/[token]");
  });
  it("drops query strings and keeps ordinary pages", () => {
    expect(redactAnalyticsUrl("https://light.club/?ref=abc")).toBe("https://light.club/");
    expect(redactAnalyticsUrl("https://light.club/privacy")).toBe("https://light.club/privacy");
  });
  it("never counts admin pages", () => {
    expect(redactAnalyticsUrl("https://light.club/admin")).toBeNull();
    expect(redactAnalyticsUrl("https://light.club/admin?email=a@b.co")).toBeNull();
  });
});
