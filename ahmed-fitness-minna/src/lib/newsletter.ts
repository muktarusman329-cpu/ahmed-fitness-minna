import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { GYM_ID } from "@/server/identity";

export const NEWSLETTER_MAX_BODY_BYTES = 8 * 1024;
export const NEWSLETTER_CONFIRM_TOKEN_TTL_MS = 48 * 60 * 60 * 1000;
export const NEWSLETTER_CONFIRM_TOKEN_PATTERN = /^[0-9a-f]{64}$/i;

export const newsletterSignupSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .max(254, "Keep your email under 254 characters."),
  consent: z.boolean().refine((value) => value, "Consent is required."),
  source: z.string().trim().max(40).optional(),
});

export function normalizeNewsletterEmail(value: string): string {
  return value.trim().toLowerCase();
}

function newsletterSecret(): string {
  const configured = process.env.BETTER_AUTH_SECRET;
  if (process.env.NODE_ENV === "production" && !configured) {
    throw new Error("BETTER_AUTH_SECRET is required for newsletter unsubscribe links.");
  }
  return configured ?? "local-development-newsletter-key";
}

export function createNewsletterUnsubscribeToken(email: string): string {
  return createHmac("sha256", newsletterSecret())
    .update(`${GYM_ID}\0newsletter-unsubscribe\0${normalizeNewsletterEmail(email)}`)
    .digest("hex");
}

export function verifyNewsletterUnsubscribeToken(email: string, token: string): boolean {
  if (!/^[0-9a-f]{64}$/i.test(token)) return false;
  const expected = createNewsletterUnsubscribeToken(email);
  const provided = Buffer.from(token.toLowerCase(), "hex");
  const reference = Buffer.from(expected, "hex");
  return provided.length === reference.length && timingSafeEqual(provided, reference);
}

export function newsletterUnsubscribePath(email: string): string {
  const token = createNewsletterUnsubscribeToken(email);
  const params = new URLSearchParams({ email: normalizeNewsletterEmail(email), token });
  return `/newsletter/unsubscribe?${params.toString()}`;
}

export function createNewsletterConfirmationToken(): string {
  return randomBytes(32).toString("hex");
}

/**
 * Only the HMAC of a confirmation token is stored. The raw token exists in the
 * email and the visitor's URL, never in the database.
 */
export function hashNewsletterConfirmationToken(token: string): string {
  return createHmac("sha256", newsletterSecret())
    .update(`${GYM_ID}\0newsletter-confirm\0${token.trim().toLowerCase()}`)
    .digest("hex");
}

export function newsletterConfirmationPath(token: string): string {
  return `/newsletter/confirm?${new URLSearchParams({ token }).toString()}`;
}
