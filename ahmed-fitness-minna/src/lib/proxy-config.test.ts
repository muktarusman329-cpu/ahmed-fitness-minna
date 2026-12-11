import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MAX_TRUSTED_PROXY_HOPS,
  getAuthIpAddressHeaders,
  getClientIp,
  getClientIpOrNull,
  getTrustedProxyHops,
  hasExplicitZeroProxyHops,
  parseTrustedProxyCidrs,
} from "./proxy-config";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("trusted proxy hops", () => {
  it("only accepts a bounded positive integer", () => {
    expect(getTrustedProxyHops("1")).toBe(1);
    expect(getTrustedProxyHops("2")).toBe(2);
    expect(getTrustedProxyHops(String(MAX_TRUSTED_PROXY_HOPS))).toBe(MAX_TRUSTED_PROXY_HOPS);
    expect(getTrustedProxyHops("0")).toBe(0);
    expect(getTrustedProxyHops("")).toBe(0);
    expect(getTrustedProxyHops(undefined)).toBe(0);
    expect(getTrustedProxyHops("1.5")).toBe(0);
    expect(getTrustedProxyHops("-1")).toBe(0);
    expect(getTrustedProxyHops(String(MAX_TRUSTED_PROXY_HOPS + 1))).toBe(0);
    expect(getTrustedProxyHops("not-a-number")).toBe(0);
  });

  it("recognises an explicit zero-hop declaration", () => {
    expect(hasExplicitZeroProxyHops("0")).toBe(true);
    expect(hasExplicitZeroProxyHops(" 0 ")).toBe(true);
    expect(hasExplicitZeroProxyHops("1")).toBe(false);
    expect(hasExplicitZeroProxyHops(undefined)).toBe(false);
  });
});

describe("trusted proxy CIDRs", () => {
  it("normalises bare addresses and accepts IPv4/IPv6 ranges", () => {
    expect(parseTrustedProxyCidrs("10.0.0.1, 2001:db8::1")).toEqual([
      "10.0.0.1/32",
      "2001:db8::1/128",
    ]);
    expect(parseTrustedProxyCidrs("10.0.0.0/8,2001:db8::/32")).toEqual([
      "10.0.0.0/8",
      "2001:db8::/32",
    ]);
  });

  it("returns an empty list when unset", () => {
    expect(parseTrustedProxyCidrs(undefined)).toEqual([]);
    expect(parseTrustedProxyCidrs("  ")).toEqual([]);
  });

  it("rejects invalid addresses and prefixes", () => {
    expect(() => parseTrustedProxyCidrs("not-an-ip")).toThrow(/valid IPv4\/IPv6/);
    expect(() => parseTrustedProxyCidrs("10.0.0.0/33")).toThrow(/valid IPv4\/IPv6/);
    expect(() => parseTrustedProxyCidrs("10.0.0.1/abc")).toThrow(/valid IPv4\/IPv6/);
    expect(() => parseTrustedProxyCidrs("2001:db8::/129")).toThrow(/valid IPv4\/IPv6/);
  });

  it("rejects an all-traffic range that would trust every peer", () => {
    expect(() => parseTrustedProxyCidrs("0.0.0.0/0")).toThrow(/must not contain a \/0 range/);
    expect(() => parseTrustedProxyCidrs("::/0")).toThrow(/must not contain a \/0 range/);
    expect(() => parseTrustedProxyCidrs("173.245.48.0/20, 0.0.0.0/0")).toThrow(
      /must not contain a \/0 range/,
    );
    // A padded prefix normalises to /0, so it must be caught the same way.
    expect(() => parseTrustedProxyCidrs("0.0.0.0/00")).toThrow(/must not contain a \/0 range/);
  });

  it("still accepts single hosts and narrow ranges", () => {
    expect(parseTrustedProxyCidrs("203.0.113.7")).toEqual(["203.0.113.7/32"]);
    expect(parseTrustedProxyCidrs("10.0.0.0/8")).toEqual(["10.0.0.0/8"]);
  });
});

describe("auth IP headers", () => {
  it("defaults to x-forwarded-for and sanitises configured names", () => {
    expect(getAuthIpAddressHeaders(undefined)).toEqual(["x-forwarded-for"]);
    expect(getAuthIpAddressHeaders("X-Real-IP, x-forwarded-for")).toEqual([
      "x-real-ip",
      "x-forwarded-for",
    ]);
    expect(getAuthIpAddressHeaders("<script>, x-real-ip")).toEqual(["x-real-ip"]);
    expect(getAuthIpAddressHeaders("!!!")).toEqual(["x-forwarded-for"]);
  });
});

describe("client IP attribution", () => {
  /**
   * Stands in for the chain a direct *.onrender.com request produces: the real
   * client, a Cloudflare edge address, and Render's internal proxy hop.
   */
  const RENDER_CHAIN = "203.0.113.9, 172.71.195.123, 10.226.90.65";
  const TRUSTED_RANGES = "172.64.0.0/13, 10.0.0.0/8";

  function attribute(
    headers: Record<string, string>,
    hops = 1,
    cidrs = TRUSTED_RANGES,
  ): string {
    vi.stubEnv("TRUSTED_PROXY_HOPS", String(hops));
    vi.stubEnv("TRUSTED_PROXY_CIDRS", cidrs);
    vi.stubEnv("AUTH_IP_ADDRESS_HEADERS", "");
    return getClientIp(new Headers(headers), hops);
  }

  it("resolves the client behind a direct Render proxy chain", () => {
    expect(attribute({ "x-forwarded-for": RENDER_CHAIN })).toBe("203.0.113.9");
    expect(getClientIpOrNull(new Headers({ "x-forwarded-for": RENDER_CHAIN }), 1)).toBe(
      "203.0.113.9",
    );
  });

  it("ignores forwarded headers when no proxy chain is declared", () => {
    expect(attribute({ "x-forwarded-for": "203.0.113.9" }, 0)).toBe("unattributed");
    expect(getClientIpOrNull(new Headers({ "x-forwarded-for": "203.0.113.9" }), 0)).toBeNull();
  });

  it("attributes nothing when a declared chain has no trusted ranges", () => {
    expect(attribute({ "x-forwarded-for": RENDER_CHAIN }, 1, "")).toBe("unattributed");
    expect(attribute({ "x-forwarded-for": RENDER_CHAIN }, 1, "   ")).toBe("unattributed");
  });

  it("ignores a forwarding header the operator did not declare", () => {
    // A chain made only of trusted proxies leaves no client to attribute.
    expect(attribute({ "x-forwarded-for": "172.71.195.123, 10.226.90.65" })).toBe(
      "unattributed",
    );
  });

  it("returns unattributed when no forwarding header is present at all", () => {
    expect(attribute({ "accept-language": "en" })).toBe("unattributed");
    expect(attribute({ "x-real-ip": "203.0.113.9" })).toBe("unattributed");
  });

  it("does not read x-real-ip unless it is explicitly configured", () => {
    expect(attribute({ "x-real-ip": "203.0.113.9" })).toBe("unattributed");

    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    vi.stubEnv("TRUSTED_PROXY_CIDRS", TRUSTED_RANGES);
    vi.stubEnv("AUTH_IP_ADDRESS_HEADERS", "x-real-ip, x-forwarded-for");
    expect(
      getClientIp(new Headers({ "x-real-ip": "203.0.113.9" }), 1),
    ).toBe("203.0.113.9");
    // Configured headers are read in order, exactly as Better Auth reads them,
    // so a header an untrusted peer can set must never be listed first.
    expect(
      getClientIp(new Headers({ "x-real-ip": "1.2.3.4", "x-forwarded-for": RENDER_CHAIN }), 1),
    ).toBe("1.2.3.4");

    vi.stubEnv("AUTH_IP_ADDRESS_HEADERS", "x-forwarded-for, x-real-ip");
    expect(
      getClientIp(new Headers({ "x-real-ip": "1.2.3.4", "x-forwarded-for": RENDER_CHAIN }), 1),
    ).toBe("203.0.113.9");
  });

  it("stops at the first untrusted entry from the right, however many addresses precede it", () => {
    // An attacker can prepend arbitrary entries; genuine proxies only append.
    const spoofed = [
      "1.1.1.1, 8.8.8.8, 203.0.113.9, 172.71.195.123, 10.226.90.65",
      "9.9.9.9, 4.4.4.4, 3.3.3.3, 2.2.2.2, 203.0.113.9, 172.71.195.123, 10.226.90.65",
    ];
    for (const chain of spoofed) {
      expect(attribute({ "x-forwarded-for": chain })).toBe("203.0.113.9");
    }
  });

  it("cannot be moved onto a trusted proxy address by prepending entries", () => {
    // Whatever an attacker prepends, the walk still stops at the first entry
    // that is not a declared proxy — which is the address the proxy actually saw.
    const chain = `66.77.88.99, ${RENDER_CHAIN}`;
    expect(attribute({ "x-forwarded-for": chain })).toBe("203.0.113.9");
    expect(attribute({ "x-forwarded-for": chain })).not.toBe("66.77.88.99");
  });

  it("treats a malformed entry as untrusted instead of skipping past it", () => {
    expect(attribute({ "x-forwarded-for": "203.0.113.9, not-an-ip" })).toBe("unattributed");
    expect(attribute({ "x-forwarded-for": "203.0.113.9, " })).toBe("203.0.113.9");
    expect(attribute({ "x-forwarded-for": "203.0.113.9, 203.0.113.999" })).toBe("unattributed");
  });

  it("normalises IPv6 to the /64 subnet Better Auth uses", () => {
    const headers = {
      "x-forwarded-for": "2001:DB8::abcd, 2400:cb00::1, 10.226.90.65",
    };
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    vi.stubEnv("TRUSTED_PROXY_CIDRS", "2400:cb00::/32, 10.0.0.0/8");
    vi.stubEnv("AUTH_IP_ADDRESS_HEADERS", "");
    expect(getClientIp(new Headers(headers), 1)).toBe(
      "2001:0db8:0000:0000:0000:0000:0000:0000",
    );
  });

  it("collapses an IPv4-mapped IPv6 client to IPv4", () => {
    expect(
      attribute({ "x-forwarded-for": "::ffff:203.0.113.9, 10.226.90.65" }),
    ).toBe("203.0.113.9");
  });

  it("agrees with Better Auth's own chain resolution", async () => {
    const { getIPFromHeader } = await import("@better-auth/core/utils/ip");
    const trustedProxies = ["172.64.0.0/13", "10.0.0.0/8", "2400:cb00::/32"];
    const chains = [
      RENDER_CHAIN,
      "1.1.1.1, 203.0.113.9, 172.71.195.123, 10.226.90.65",
      "203.0.113.9",
      "172.71.195.123, 10.226.90.65",
      "2001:DB8::abcd, 2400:cb00::1, 10.226.90.65",
      "::ffff:203.0.113.9, 10.226.90.65",
      "203.0.113.9, not-an-ip",
      "203.0.113.999",
    ];
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    vi.stubEnv("TRUSTED_PROXY_CIDRS", trustedProxies.join(", "));
    vi.stubEnv("AUTH_IP_ADDRESS_HEADERS", "");

    for (const chain of chains) {
      const library = getIPFromHeader(chain, {
        trustedProxies,
        ipv6Subnet: 64,
      });
      const attributed = getClientIp(new Headers({ "x-forwarded-for": chain }), 1);
      expect({ chain, library, attributed }).toEqual({
        chain,
        library,
        attributed: library === null ? "unattributed" : library,
      });
    }
  });
});
