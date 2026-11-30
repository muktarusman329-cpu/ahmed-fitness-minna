import { beforeEach, describe, expect, it } from "vitest";
import { rateLimit, resetRateLimits } from "./rateLimit";

describe("rateLimit", () => {
  beforeEach(() => resetRateLimits());

  it("allows requests up to the limit then blocks", () => {
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) {
      expect(rateLimit("ip", 5, 60_000, now + i).allowed).toBe(true);
    }
    const blocked = rateLimit("ip", 5, 60_000, now + 10);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    expect(blocked.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("resets once the window has passed", () => {
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) rateLimit("ip", 5, 60_000, now);
    expect(rateLimit("ip", 5, 60_000, now + 60_001).allowed).toBe(true);
  });

  it("tracks different keys separately", () => {
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) rateLimit("a", 5, 60_000, now);
    expect(rateLimit("b", 5, 60_000, now).allowed).toBe(true);
  });

  it("reports a retry window that shrinks over time", () => {
    const now = 1_000_000;
    for (let i = 0; i < 5; i++) rateLimit("ip", 5, 60_000, now);
    const first = rateLimit("ip", 5, 60_000, now + 10_000);
    const second = rateLimit("ip", 5, 60_000, now + 20_000);
    expect(first.allowed).toBe(false);
    expect(second.retryAfterSeconds).toBeLessThan(first.retryAfterSeconds);
  });
});
