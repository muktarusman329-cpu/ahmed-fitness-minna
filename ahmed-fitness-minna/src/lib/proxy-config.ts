import { isIP } from "node:net";

export const MAX_TRUSTED_PROXY_HOPS = 10;

/**
 * Number of reverse proxies trusted to append the client address to
 * X-Forwarded-For. Production must declare this explicitly; there is no
 * built-in guess about a hosting topology.
 */
export function getTrustedProxyHops(raw = process.env.TRUSTED_PROXY_HOPS): number {
  const hops = Number(raw);
  return Number.isSafeInteger(hops) && hops > 0 && hops <= MAX_TRUSTED_PROXY_HOPS ? hops : 0;
}

function isExplicitZero(raw: string | undefined): boolean {
  return raw?.trim() === "0";
}

/**
 * True when the operator explicitly declared that no reverse proxy sits in
 * front of the app. In that case forwarded headers are ignored entirely.
 */
export function hasExplicitZeroProxyHops(raw = process.env.TRUSTED_PROXY_HOPS): boolean {
  return isExplicitZero(raw);
}

/**
 * Validates one IP or CIDR entry. Returns the normalized entry or null.
 */
function normalizeCidrEntry(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const slash = trimmed.lastIndexOf("/");
  const address = slash === -1 ? trimmed : trimmed.slice(0, slash);
  const family = isIP(address);
  if (family === 0) return null;

  const maximumPrefix = family === 4 ? 32 : 128;
  if (slash === -1) return `${address}/${maximumPrefix}`;

  const prefixPart = trimmed.slice(slash + 1);
  if (!/^\d+$/.test(prefixPart)) return null;
  const prefix = Number(prefixPart);
  if (prefix < 0 || prefix > maximumPrefix) return null;
  return `${address}/${prefix}`;
}

/**
 * Parses TRUSTED_PROXY_CIDRS. Throws on a malformed entry instead of silently
 * trusting a partially configured chain.
 */
export function parseTrustedProxyCidrs(
  raw = process.env.TRUSTED_PROXY_CIDRS,
): string[] {
  if (!raw?.trim()) return [];
  const entries = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const normalized: string[] = [];
  for (const entry of entries) {
    const parsed = normalizeCidrEntry(entry);
    if (!parsed) {
      throw new Error(
        "TRUSTED_PROXY_CIDRS must contain only valid IPv4/IPv6 addresses or CIDR ranges.",
      );
    }
    normalized.push(parsed);
  }
  return normalized;
}

/**
 * Browser-facing address headers that may be configured for Better Auth. Only
 * explicit, verified values should be set by an operator.
 */
export function getAuthIpAddressHeaders(
  raw = process.env.AUTH_IP_ADDRESS_HEADERS,
): string[] {
  const defaults = ["x-forwarded-for"];
  if (!raw?.trim()) return defaults;
  const headers = raw
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter((entry) => /^[a-z0-9-]+$/.test(entry));
  return headers.length > 0 ? headers : defaults;
}

/**
 * Returns the address observed by the outermost trusted proxy, or
 * "unattributed" when forwarded headers cannot be trusted. The client address
 * sits `hops` entries from the right of the chain because each trusted proxy
 * appends the peer it saw.
 */
export function getClientIp(
  headers: Headers,
  trustedProxyHops = getTrustedProxyHops(),
): string {
  if (trustedProxyHops < 1) return "unattributed";

  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const chain = forwarded
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
    if (chain.length < trustedProxyHops) return "unattributed";
    const candidate = chain[chain.length - trustedProxyHops];
    // A present-but-malformed chain is treated as untrusted rather than
    // falling through to a different, possibly spoofable header.
    return candidate && isIP(candidate) !== 0 ? candidate : "unattributed";
  }

  const realIp = headers.get("x-real-ip")?.trim();
  return realIp && isIP(realIp) !== 0 ? realIp : "unattributed";
}

/**
 * Audit-friendly variant: no pseudo-address, just null when unattributed.
 */
export function getClientIpOrNull(
  headers: Headers,
  trustedProxyHops = getTrustedProxyHops(),
): string | null {
  const ip = getClientIp(headers, trustedProxyHops);
  return ip === "unattributed" ? null : ip;
}
