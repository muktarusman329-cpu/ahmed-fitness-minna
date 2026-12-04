import "server-only";
import { ObjectId, type Collection, type Db } from "mongodb";
import { hasPermission, type AuthActor } from "@/lib/authorization";
import {
  newsletterSignupSchema,
  newsletterUnsubscribePath,
  verifyNewsletterUnsubscribeToken,
} from "@/lib/newsletter";
import { ensureDatabaseIndexGroup } from "@/lib/database-initialization";
import { getDb } from "@/lib/mongodb";
import { GYM_ID } from "@/server/identity";

export type NewsletterSubscriberRecord = {
  _id: import("mongodb").ObjectId;
  gymId: string;
  email: string;
  status: "active" | "unsubscribed";
  consentAt: Date;
  source: string;
  createdAt: Date;
  updatedAt: Date;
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

export type NewsletterSignupResult =
  | { status: "subscribed" | "resubscribed" | "duplicate" }
  | { status: "unsubscribed" };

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

export async function subscribeToNewsletter(
  input: unknown,
  source = "website",
): Promise<NewsletterSignupResult> {
  const parsed = newsletterSignupSchema.parse(input);
  const email = parsed.email.toLowerCase();
  const subscribers = await newsletterCollection();
  const now = new Date();
  const existing = await subscribers.findOne({ gymId: GYM_ID, email });

  if (!existing) {
    try {
      await subscribers.insertOne({
        _id: new ObjectId(),
        gymId: GYM_ID,
        email,
        status: "active",
        consentAt: now,
        source: parsed.source || source,
        createdAt: now,
        updatedAt: now,
      });
      return { status: "subscribed" };
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      return { status: "duplicate" };
    }
  }

  if (existing.status === "active") return { status: "duplicate" };

  await subscribers.updateOne(
    { _id: existing._id },
    {
      $set: {
        status: "active",
        consentAt: now,
        source: parsed.source || source,
        updatedAt: now,
      },
      $unset: { unsubscribedAt: "" },
    },
  );
  return { status: "resubscribed" };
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
