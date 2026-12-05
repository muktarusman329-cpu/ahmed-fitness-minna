import { NextResponse } from "next/server";
import {
  createLeadSchema,
  fieldErrors,
  getLeadDedupeKey,
} from "@/lib/leads";
import {
  LEAD_MAX_BODY_BYTES,
  declaredLengthExceeds,
  readJsonBodyWithLimit,
} from "@/lib/request-body";
import { getLeadsCollection } from "@/lib/mongodb";
import { getLeadInterests } from "@/lib/plans";
import { getWhatsAppHref } from "@/lib/site";
import { getContent } from "@/server/content";
import { getPublishedMembershipPlans } from "@/server/membership-service";
import { getPublicVisitorKey } from "@/server/public-rate-limit";
import { checkSharedRateLimit } from "@/server/shared-rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;
// Backstop for traffic whose client IP cannot be attributed. It is intentionally
// high enough that ordinary visitors are not affected by one noisy sender.
const GLOBAL_RATE_LIMIT = 300;
const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

function isDuplicateKey(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

export async function POST(request: Request) {
  if (declaredLengthExceeds(request.headers, LEAD_MAX_BODY_BYTES)) {
    return json(
      { ok: false, message: "Your request is too large. Shorten your message and try again." },
      413,
    );
  }

  const visitor = getPublicVisitorKey(request.headers);
  try {
    const limit = await checkSharedRateLimit(
      "leads",
      visitor.subject,
      RATE_LIMIT,
      RATE_WINDOW_MS,
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { ok: false, message: "Too many requests. Please try again in a few minutes." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
      );
    }
    if (!visitor.attributed) {
      const globalLimit = await checkSharedRateLimit(
        "leads-global",
        "global",
        GLOBAL_RATE_LIMIT,
        RATE_WINDOW_MS,
      );
      if (!globalLimit.allowed) {
        return NextResponse.json(
          { ok: false, message: "Too many requests. Please try again in a few minutes." },
          {
            status: 429,
            headers: { "Retry-After": String(globalLimit.retryAfterSeconds) },
          },
        );
      }
    }
  } catch (error) {
    console.error(
      "Lead rate-limit store unavailable:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return json(
      {
        ok: false,
        message: "Our enquiry service is temporarily unavailable. Please try again later.",
      },
      503,
    );
  }

  const body = await readJsonBodyWithLimit(request, LEAD_MAX_BODY_BYTES);
  if (!body.ok) {
    if (body.reason === "too_large") {
      return json(
        { ok: false, message: "Your request is too large. Shorten your message and try again." },
        413,
      );
    }
    return json({ ok: false, message: "Send the form again." }, 400);
  }
  const raw = body.value;

  // Bots that fill the hidden field get a normal-looking success and no write.
  const honeypot =
    raw && typeof raw === "object" && typeof (raw as { website?: unknown }).website === "string"
      ? ((raw as { website: string }).website ?? "")
      : "";
  if (honeypot.trim() !== "") {
    return json({ ok: true });
  }

  let content: Awaited<ReturnType<typeof getContent>>;
  let publishedPlans: Awaited<ReturnType<typeof getPublishedMembershipPlans>>;
  try {
    [content, publishedPlans] = await Promise.all([
      getContent(),
      getPublishedMembershipPlans(),
    ]);
  } catch (error) {
    console.error(
      "Lead configuration load failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return json(
      {
        ok: false,
        message: "Our enquiry service is temporarily unavailable. Please try again later.",
      },
      503,
    );
  }

  const parsed = createLeadSchema(getLeadInterests(publishedPlans)).safeParse(raw);
  if (!parsed.success) {
    return json(
      {
        ok: false,
        message: "Check the highlighted fields and try again.",
        errors: fieldErrors(parsed.error),
      },
      400,
    );
  }

  const input = parsed.data;

  try {
    const leads = await getLeadsCollection();
    const cutoff = new Date(Date.now() - DUPLICATE_WINDOW_MS);
    const dedupeKey = getLeadDedupeKey(input.phone, input.interest);

    // Fast path for leads stored before dedupe keys existed. The unique dedupe
    // key below is what makes concurrent submissions safe.
    const existing = await leads.findOne({
      phone: input.phone,
      interest: input.interest,
      createdAt: { $gte: cutoff },
    });

    if (existing) {
      return json({ ok: true, duplicate: true });
    }

    const lead = {
      name: input.name,
      phone: input.phone,
      ...(input.email ? { email: input.email } : {}),
      interest: input.interest,
      ...(input.message ? { message: input.message } : {}),
      dedupeKey,
      createdAt: new Date(),
    };

    try {
      await leads.insertOne(lead);
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;

      const raced = await leads.findOne({ dedupeKey });
      if (!raced) throw error;
      if (!(raced.createdAt instanceof Date) || raced.createdAt >= cutoff) {
        return json({ ok: true, duplicate: true });
      }

      // The previous submission is outside the 24-hour window. Only one
      // request can clear the key, so only that one proceeds to insert.
      const cleared = await leads.updateOne(
        { _id: raced._id, dedupeKey },
        { $unset: { dedupeKey: "" } },
      );
      if (cleared.modifiedCount !== 1) {
        return json({ ok: true, duplicate: true });
      }

      try {
        await leads.insertOne(lead);
      } catch (retryError) {
        if (isDuplicateKey(retryError)) {
          return json({ ok: true, duplicate: true });
        }
        throw retryError;
      }
    }

    const whatsappUrl =
      content.leadForm.redirectToWhatsApp && content.contact.whatsappNumber
        ? getWhatsAppHref(
            content.contact.whatsappNumber,
            `Hi ${content.brand.shortName}, I just sent a request for ${input.interest}. My name is ${input.name}.`,
          )
        : null;

    return json({ ok: true, whatsappUrl });
  } catch (error) {
    console.error(
      "Lead save failed:",
      error instanceof Error ? error.message : "unknown database error",
    );
    return json(
      {
        ok: false,
        message: "We could not save your request right now. Please try again later.",
      },
      503,
    );
  }
}
