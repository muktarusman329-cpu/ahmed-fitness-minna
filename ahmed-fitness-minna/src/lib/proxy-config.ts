import { isIP } from "node:net";

export const MAX_TRUSTED_PROXY_HOPS = 10;

/**
 * Number of reverse proxies trusted to append the client address to
 * X-Forwarded-For. Production must declare this explicitly; there is no
 * built-in guess about a hosting topology.
 *
 * The count is a gate, not an index. Attribution walks the forwarding chain
 * from the right and skips entries that match a declared trusted range, so an
 * under- or over-stated count cannot select the wrong peer — it can only stop
 * attributing.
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
 * A /0 range matches every address on the internet, so accepting one would turn
 * the allowlist into "trust any peer" and silently disable IP validation.
 */
const ALL_TRAFFIC_PREFIX = "/0";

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
    if (parsed.endsWith(ALL_TRAFFIC_PREFIX)) {
      throw new Error(
        "TRUSTED_PROXY_CIDRS must not contain a /0 range. 0.0.0.0/0 or ::/0 matches every address and disables IP validation; list the specific proxy ranges instead.",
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

type IpBits = { family: 4 | 6; value: bigint; bits: number };

type CompiledCidr = { family: 4 | 6; prefix: number; value: bigint };

const IPV4_BITS = 32;
const IPV6_BITS = 128;
const IPV6_GROUP_BITS = 16;
/**
 * Better Auth truncates IPv6 client addresses to a /64 before using them as a
 * rate-limit key. Attribution here applies the same width so the two layers
 * bucket an IPv6 visitor identically.
 */
const IPV6_SUBNET_BITS = 64;

/**
 * Expands a compressed IPv6 address into eight 16-bit groups, including a
 * trailing dotted quad such as `::ffff:192.0.2.1`.
 */
function expandIpv6Groups(input: string): string[] | null {
  let text = input;
  const lastColon = text.lastIndexOf(":");
  const tail = lastColon === -1 ? "" : text.slice(lastColon + 1);
  if (tail && isIP(tail) === 4) {
    const [a = 0, b = 0, c = 0, d = 0] = tail.split(".").map(Number);
    text = `${text.slice(0, lastColon + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }

  const compressedAt = text.indexOf("::");
  if (compressedAt === -1) {
    const groups = text.split(":");
    return groups.length === 8 ? groups : null;
  }

  const leftPart = text.slice(0, compressedAt);
  const rightPart = text.slice(compressedAt + 2);
  const left = leftPart ? leftPart.split(":") : [];
  const right = rightPart ? rightPart.split(":") : [];
  const missingGroups = 8 - left.length - right.length;
  if (missingGroups < 0) return null;
  return [
    ...left,
    ...Array.from({ length: missingGroups }, () => "0000"),
    ...right,
  ];
}

function ipBits(value: string): IpBits | null {
  const family = isIP(value);
  if (family === 4) {
    let out = 0n;
    for (const octet of value.split(".")) out = (out << 8n) | BigInt(Number(octet));
    return { family: 4, value: out, bits: IPV4_BITS };
  }
  if (family === 6) {
    const groups = expandIpv6Groups(value);
    if (!groups) return null;
    let out = 0n;
    for (const group of groups) out = (out << BigInt(IPV6_GROUP_BITS)) | BigInt(Number.parseInt(group, 16));
    return { family: 6, value: out, bits: IPV6_BITS };
  }
  return null;
}

function renderIpv4(value: bigint): string {
  return [24n, 16n, 8n, 0n]
    .map((shift) => String(Number((value >> shift) & 0xffn)))
    .join(".");
}

/**
 * Renders a selected chain entry the way Better Auth does: IPv4 stays IPv4,
 * an IPv4-mapped IPv6 address collapses to IPv4, and any other IPv6 address
 * becomes its zero-padded /64 subnet.
 */
function renderAttributedIp(bits: IpBits): string {
  if (bits.family === 4) return renderIpv4(bits.value);

  const shifted = bits.value >> 32n;
  if (shifted >> 80n === 0n && (shifted & 0xffffn) === 0xffffn) {
    return renderIpv4(bits.value & 0xffffffffn);
  }

  const shift = BigInt(IPV6_BITS - IPV6_SUBNET_BITS);
  const subnet = (bits.value >> shift) << shift;
  return Array.from({ length: 8 }, (_, index) =>
    Number((subnet >> BigInt((7 - index) * IPV6_GROUP_BITS)) & 0xffffn)
      .toString(16)
      .padStart(4, "0"),
  ).join(":");
}

function matchesCompiledCidr(ip: IpBits, cidr: CompiledCidr): boolean {
  if (ip.family !== cidr.family) return false;
  if (cidr.prefix === 0) return true;
  const shift = BigInt(ip.bits - cidr.prefix);
  return (ip.value >> shift) === (cidr.value >> shift);
}

function compileCidr(entry: string): CompiledCidr | null {
  const slash = entry.lastIndexOf("/");
  const address = slash === -1 ? entry : entry.slice(0, slash);
  const prefixPart = slash === -1 ? null : entry.slice(slash + 1);
  const bits = ipBits(address);
  if (!bits) return null;
  const prefix = prefixPart === null ? bits.bits : Number(prefixPart);
  return { family: bits.family, prefix, value: bits.value };
}

/**
 * Compiles the validated list for matching. Throws on a malformed entry,
 * exactly like the parser that produced it.
 */
function compileTrustedProxyCidrs(raw = process.env.TRUSTED_PROXY_CIDRS): CompiledCidr[] {
  return parseTrustedProxyCidrs(raw).map((entry) => {
    const compiled = compileCidr(entry);
    if (!compiled) {
      throw new Error("TRUSTED_PROXY_CIDRS entry could not be compiled for matching.");
    }
    return compiled;
  });
}

/**
 * Request-time view of the trusted ranges. A malformed list is rejected at
 * startup, so reaching this failure means the environment changed underneath a
 * running process; attributing nothing is the only safe answer.
 */
function trustedProxyCidrsOrNull(): CompiledCidr[] | null {
  try {
    return compileTrustedProxyCidrs();
  } catch {
    return null;
  }
}

/**
 * Walks a forwarding chain from the right and returns the first address that
 * is not a declared trusted proxy. This mirrors Better Auth's own resolution,
 * which is what keeps the two layers from disagreeing.
 *
 * Genuine proxies only ever append, so the rightmost entries are the ones they
 * wrote. An attacker can prepend arbitrary addresses but cannot insert anything
 * to the right of a trusted proxy, so a forged chain cannot move the selected
 * entry. A malformed entry stops the walk instead of being skipped, because
 * skipping it would let a client hide behind a broken value.
 */
function clientIpFromChain(value: string, cidrs: CompiledCidr[]): string | null {
  const chain = value
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  for (let index = chain.length - 1; index >= 0; index -= 1) {
    const entry = chain[index];
    const bits = entry ? ipBits(entry) : null;
    if (!bits) return null;
    if (cidrs.some((cidr) => matchesCompiledCidr(bits, cidr))) continue;
    return renderAttributedIp(bits);
  }

  // Every entry was a trusted proxy, so the real client is not in the chain.
  return null;
}

/**
 * Returns the client address a declared proxy chain resolves to, or
 * "unattributed" when no trustworthy address can be established.
 *
 * Forwarding headers are only read when the operator declared a proxy chain
 * (TRUSTED_PROXY_HOPS >= 1) AND listed the ranges that chain traverses
 * (TRUSTED_PROXY_CIDRS). Either half missing means every forwarding header is
 * attacker-controlled, so nothing is attributed and callers fall back to their
 * shared/global buckets rather than a per-IP one.
 */
export function getClientIp(
  headers: Headers,
  trustedProxyHops = getTrustedProxyHops(),
): string {
  if (trustedProxyHops < 1) return "unattributed";

  const cidrs = trustedProxyCidrsOrNull();
  if (!cidrs || cidrs.length === 0) return "unattributed";

  for (const headerName of getAuthIpAddressHeaders()) {
    const value = headers.get(headerName);
    if (!value) continue;
    const ip = clientIpFromChain(value, cidrs);
    if (ip) return ip;
  }
  return "unattributed";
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
