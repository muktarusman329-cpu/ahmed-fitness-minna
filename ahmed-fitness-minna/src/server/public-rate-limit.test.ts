import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublicVisitorKey } from "./public-rate-limit";

/**
 * Stands in for the chain a direct *.onrender.com request produces: the real
 * client, a Cloudflare edge address, and Render's internal private hop.
 */
const RENDER_CHAIN = "203.0.113.9, 172.71.195.123, 10.226.90.65";
const TRUSTED_RANGES = "172.64.0.0/13, 10.0.0.0/8";

function configure(hops: string, cidrs = TRUSTED_RANGES): void {
  vi.stubEnv("TRUSTED_PROXY_HOPS", hops);
  vi.stubEnv("TRUSTED_PROXY_CIDRS", cidrs);
  vi.stubEnv("AUTH_IP_ADDRESS_HEADERS", "");
}

function visitorHeaders(extra: Record<string, string> = {}): Headers {
  return new Headers({
    "user-agent": "test-agent",
    "accept-language": "en",
    "sec-ch-ua": '"Chromium"',
    ...extra,
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getPublicVisitorKey", () => {
  it("keys on the resolved client IP when the proxy chain validates", () => {
    configure("3");
    expect(getPublicVisitorKey(visitorHeaders({ "x-forwarded-for": RENDER_CHAIN }))).toEqual({
      subject: "ip:203.0.113.9",
      attributed: true,
    });
  });

  it("cannot be rotated onto a different bucket by prepending spoofed addresses", () => {
    configure("3");
    const subjects = [
      "1.1.1.1, 8.8.8.8, 203.0.113.9, 172.71.195.123, 10.226.90.65",
      "66.77.88.99, 203.0.113.9, 172.71.195.123, 10.226.90.65",
      RENDER_CHAIN,
    ].map((chain) => getPublicVisitorKey(visitorHeaders({ "x-forwarded-for": chain })).subject);

    expect(new Set(subjects)).toEqual(new Set(["ip:203.0.113.9"]));
  });

  it("falls back to a header fingerprint when no client IP can be attributed", () => {
    configure("0");
    const first = getPublicVisitorKey(visitorHeaders({ "x-forwarded-for": RENDER_CHAIN }));
    const second = getPublicVisitorKey(visitorHeaders({ "x-forwarded-for": RENDER_CHAIN }));

    expect(first).toEqual(second);
    expect(first.attributed).toBe(false);
    expect(first.subject).toMatch(/^visitor:[0-9a-f]{32}$/);
    expect(first.subject).not.toContain("203.0.113.9");
  });

  it("falls back to a header fingerprint when a declared chain lists no trusted ranges", () => {
    configure("3", "");
    const result = getPublicVisitorKey(visitorHeaders({ "x-forwarded-for": RENDER_CHAIN }));

    expect(result.attributed).toBe(false);
    expect(result.subject).toMatch(/^visitor:[0-9a-f]{32}$/);
  });

  it("falls back to a header fingerprint when the chain is malformed", () => {
    configure("3");
    const result = getPublicVisitorKey(
      visitorHeaders({ "x-forwarded-for": "203.0.113.9, not-an-ip" }),
    );

    expect(result.attributed).toBe(false);
    expect(result.subject).toMatch(/^visitor:[0-9a-f]{32}$/);
  });

  it("separates visitors whose fingerprints differ", () => {
    configure("0");
    const a = getPublicVisitorKey(visitorHeaders());
    const b = getPublicVisitorKey(visitorHeaders({ "user-agent": "another-agent" }));

    expect(a.subject).not.toBe(b.subject);
  });
});