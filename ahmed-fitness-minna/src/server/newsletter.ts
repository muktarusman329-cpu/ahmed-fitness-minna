import "server-only";
import { ObjectId, type Collection, type Db } from "mongodb";
import { hasPermission, type AuthActor } from "@/lib/authorization";
import { getAuthBaseURL } from "@/lib/auth-url";
import { sendAuthEmail } from "@/lib/auth-email";
import {
  NEWSLETTER_CONFIRM_TOKEN_PATTERN,
  NEWSLETTER_CONFIRM_TOKEN_TTL_MS,
  createNewsletterConfirmationToken,
  hashNewsletterConfirmationToken,
  newsletterConfirmationPath,
  newsletterSignupSchema,
  newsletterUnsubscribePath,
  verifyNewsletterUnsubscribeToken,
} from "@/lib/newsletter";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { getDb } from "@/lib/mongodb";
import { GYM_ID } from "@/server/identity";
import { renderNewsletterConfirmationEmail } from "@/lib/email-templates";
import { rawConfig } from "../../gym.config";

export type NewsletterSubscriberRecord = {
  _id: import("mongodb").ObjectId;
  gymId: string;
  email: string;
  status: "pending" | "active" | "unsubscribed";
  consentAt: Date;
  source: string;
  createdAt: Date;
  updatedAt: Date;
  confirmationTokenHash?: string;
  confirmationExpiresAt?: Date;
  confirmedAt?: Date;
  unsubscribedAt?: Date;
};

export type NewsletterSubscriberView = {
  email: string;
  status: NewsletterSubscriberRecord["status"];
  source: string;
  consentAt: string;
  createdAt: string;
  unsubscribedAt: string | null;
  unsubscribeUrl: string | null;
};

// The public API always returns the same "check your inbox" result. Keeping a
// single status here makes it impossible to accidentally leak whether an email
// was new, pending, or already active.
export type NewsletterSignupResult = { status: "pending" };

function collection(db: Db): Collection<NewsletterSubscriberRecord> {
  return db.collection<NewsletterSubscriberRecord>("newsletterSubscribers");
}

async function newsletterCollection(db?: Db): Promise<Collection<NewsletterSubscriberRecord>> {
  const database = db ?? (await getDb());
  await ensureDatabaseIndexGroup(database, "newsletter");
  return collection(database);
}

function isDuplicateKey(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === 11000;
}

function requireInboxAccess(actor: AuthActor): void {
  const administrator = actor.role === "Owner" || actor.role === "Administrator";
  if (!administrator || !hasPermission(actor, "leads:read")) {
    throw new Error("You do not have permission to view enquiries.");
  }
}

async function sendConfirmationEmail(email: string, token: string): Promise<void> {
  const url = new URL(newsletterConfirmationPath(token), getAuthBaseURL()).toString();
  try {
    await sendAuthEmail({
      to: email,
      ...renderNewsletterConfirmationEmail(
        {
          appName: process.env.GYM_NAME?.trim() || rawConfig.brand.name,
          siteUrl: getAuthBaseURL(),
        },
        { email, url },
      ),
    });
  } catch (error) {
    // The subscription stays pending so the visitor can request another link.
    // Never surface mailer details to the public response.
    console.error(
      "Newsletter confirmation email failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
  }
}

export async function subscribeToNewsletter(
  input: unknown,
  source = "website",
): Promise<NewsletterSignupResult> {
  const parsed = newsletterSignupSchema.parse(input);
  const email = parsed.email.toLowerCase();
  const subscribers = await newsletterCollection();
  const now = new Date();
  const token = createNewsletterConfirmationToken();
  const confirmationTokenHash = hashNewsletterConfirmationToken(token);
  const confirmationExpiresAt = new Date(now.getTime() + NEWSLETTER_CONFIRM_TOKEN_TTL_MS);
  const existing = await subscribers.findOne({ gymId: GYM_ID, email });

  if (!existing) {
    try {
      await subscribers.insertOne({
        _id: new ObjectId(),
        gymId: GYM_ID,
        email,
        status: "pending",
        consentAt: now,
        source: parsed.source || source,
        confirmationTokenHash,
        confirmationExpiresAt,
        createdAt: now,
        updatedAt: now,
      });
      await sendConfirmationEmail(email, token);
      return { status: "pending" };
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      // A concurrent request created the record and sent a confirmation.
      return { status: "pending" };
    }
  }

  // Already confirmed: answer exactly as for a new address and do not send
  // another message. This is what prevents subscription enumeration.
  if (existing.status === "active") return { status: "pending" };

  await subscribers.updateOne(
    { _id: existing._id },
    {
      $set: {
        status: "pending",
        consentAt: now,
        source: parsed.source || source,
        confirmationTokenHash,
        confirmationExpiresAt,
        updatedAt: now,
      },
      $unset: { unsubscribedAt: "", confirmedAt: "" },
    },
  );
  await sendConfirmationEmail(email, token);
  return { status: "pending" };
}

/**
 * Confirms a pending subscription. The token is matched by its stored HMAC and
 * must be unexpired; the update clears the token so the link is single-use.
 */
export async function confirmNewsletterSubscription(token: string): Promise<boolean> {
  if (!NEWSLETTER_CONFIRM_TOKEN_PATTERN.test(token)) return false;

  const subscribers = await newsletterCollection();
  const now = new Date();
  const confirmed = await subscribers.findOneAndUpdate(
    {
      gymId: GYM_ID,
      status: "pending",
      confirmationTokenHash: hashNewsletterConfirmationToken(token),
      confirmationExpiresAt: { $gt: now },
    },
    {
      $set: {
        status: "active",
        confirmedAt: now,
        consentAt: now,
        updatedAt: now,
      },
      $unset: {
        confirmationTokenHash: "",
        confirmationExpiresAt: "",
        unsubscribedAt: "",
      },
    },
    { returnDocument: "after" },
  );

  return confirmed !== null;
}

export async function unsubscribeFromNewsletter(
  email: string,
  token: string,
): Promise<{ ok: boolean; reason?: "invalid_token" }> {
  if (!verifyNewsletterUnsubscribeToken(email, token)) {
    return { ok: false, reason: "invalid_token" };
  }

  const subscribers = await newsletterCollection();
  const now = new Date();
  await subscribers.updateOne(
    { gymId: GYM_ID, email: email.trim().toLowerCase(), status: "active" },
    {
      $set: { status: "unsubscribed", unsubscribedAt: now, updatedAt: now },
    },
  );
  return { ok: true };
}

export async function listNewsletterSubscribers(
  actor: AuthActor,
  limit = 200,
): Promise<NewsletterSubscriberView[]> {
  requireInboxAccess(actor);
  const subscribers = await newsletterCollection();
  const rows = await subscribers
    .find({ gymId: GYM_ID })
    .sort({ createdAt: -1 })
    .limit(Math.min(Math.max(limit, 1), 500))
    .toArray();

  return rows.map((row) => ({
    email: row.email,
    status: row.status,
    source: row.source,
    consentAt: row.consentAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    unsubscribedAt: row.unsubscribedAt?.toISOString() ?? null,
    unsubscribeUrl:
      row.status === "active" ? newsletterUnsubscribePath(row.email) : null,
  }));
}
