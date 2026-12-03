import { isIP } from "node:net";
import { z } from "zod";

export const PHONE_ERROR =
  "Enter a phone number with 10 to 15 digits, for example 0801 234 5678.";

/**
 * Accepts Nigerian numbers written locally (0801 234 5678), with a country code
 * (234 801..., +234 801...) or as normal international numbers (+44...).
 * Nigerian numbers are stored as +234XXXXXXXXXX; everything is stored with a +.
 */
export function normalizePhone(input: string): string | null {
  const cleaned = input.replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(cleaned)) return null;

  let digits = cleaned.startsWith("+") ? cleaned.slice(1) : cleaned;

  if (digits.startsWith("0")) {
    if (!/^0\d{10}$/.test(digits)) return null;
    digits = `234${digits.slice(1)}`;
  }

  if (!/^\d{10,15}$/.test(digits)) return null;
  return `+${digits}`;
}

const emptyToUndefined = (value: unknown) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
};

export function createLeadSchema(interests: string[]) {
  const allowed = new Set(interests);

  return z
    .object({
      name: z
        .string()
        .trim()
        .min(2, "Enter your full name, at least 2 characters.")
        .max(80, "Keep your name under 80 characters."),
      phone: z
        .string()
        .trim()
        .min(1, PHONE_ERROR)
        .transform((value, ctx) => {
          const normalized = normalizePhone(value);
          if (!normalized) {
            ctx.addIssue({ code: z.ZodIssueCode.custom, message: PHONE_ERROR });
            return z.NEVER;
          }
          return normalized;
        }),
      email: z.preprocess(
        emptyToUndefined,
        z
          .string()
          .email("Enter a valid email address or leave it empty.")
          .max(120, "Keep your email under 120 characters.")
          .optional(),
      ),
      interest: z
        .string()
        .trim()
        .min(1, "Choose a valid enquiry topic.")
        .max(80, "Choose one of the options in the list.")
        .refine((value) => allowed.has(value), "Choose one of the options in the list."),
      message: z.preprocess(
        emptyToUndefined,
        z.string().max(800, "Keep your message under 800 characters.").optional(),
      ),
      // Honeypot: real people leave it empty.
      website: z.string().max(0, "Leave this field empty.").optional(),
    });
}

export type LeadInput = z.infer<ReturnType<typeof createLeadSchema>>;

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !errors[key]) {
      errors[key] = issue.message;
    }
  }
  return errors;
}

const MAX_TRUSTED_PROXY_HOPS = 10;

/**
 * Number of reverse proxies trusted to append the client address to
 * X-Forwarded-For. Defaults to zero: no host/proxy configuration is documented
 * for this deployment, so client-supplied headers are ignored until an operator
 * confirms the topology.
 */
export function getTrustedProxyHops(raw = process.env.TRUSTED_PROXY_HOPS): number {
  const hops = Number(raw);
  return Number.isSafeInteger(hops) && hops > 0 && hops <= MAX_TRUSTED_PROXY_HOPS ? hops : 0;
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
    const candidate = chain[Math.max(0, chain.length - trustedProxyHops)];
    if (candidate && isIP(candidate) !== 0) return candidate;
  }

  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp && isIP(realIp) !== 0) return realIp;

  return "unattributed";
}

export function getLeadDedupeKey(phone: string, interest: string): string {
  return JSON.stringify([phone, interest]);
}
