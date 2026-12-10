import { describe, expect, it } from "vitest";
import {
  MAX_TRUSTED_PROXY_HOPS,
  getAuthIpAddressHeaders,
  getClientIp,
  getClientIpOrNull,
  getTrustedProxyHops,
  hasExplicitZeroProxyHops,
  parseTrustedProxyCidrs,
} from "./proxy-config";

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
  it("ignores forwarded headers when no proxy chain is declared", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.9" });
    expect(getClientIp(headers, 0)).toBe("unattributed");
    expect(getClientIpOrNull(headers, 0)).toBeNull();
  });

  it("takes the hop-counted value from the right of a forwarded chain", () => {
    const headers = new Headers({
      // A client can prepend anything. The trusted proxy appends the real peer.
      "x-forwarded-for": "1.2.3.4, 198.51.100.7, 203.0.113.9",
    });
    expect(getClientIp(headers, 1)).toBe("203.0.113.9");
    expect(getClientIp(headers, 2)).toBe("198.51.100.7");
  });

  it("does not fall back to x-real-ip for an invalid forwarded candidate", () => {
    const headers = new Headers({
      "x-forwarded-for": "1.2.3.4, not-an-ip",
      "x-real-ip": "203.0.113.9",
    });
    expect(getClientIp(headers, 1)).toBe("unattributed");
  });

  it("treats a chain shorter than the declared hops as unattributed", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.9" });
    expect(getClientIp(headers, 2)).toBe("unattributed");
  });

  it("uses x-real-ip only when no forwarded chain exists", () => {
    const headers = new Headers({ "x-real-ip": "203.0.113.9" });
    expect(getClientIp(headers, 1)).toBe("203.0.113.9");
  });

  it("rejects a malformed real IP", () => {
    const headers = new Headers({ "x-real-ip": "not-an-ip" });
    expect(getClientIp(headers, 1)).toBe("unattributed");
  });
});
