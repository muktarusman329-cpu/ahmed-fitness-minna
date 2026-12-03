import { NextResponse } from "next/server";
import { createLeadSchema, fieldErrors, getClientIp } from "@/lib/leads";
import { getLeadsCollection } from "@/lib/mongodb";
import { getLeadInterests } from "@/lib/plans";
import { rateLimit } from "@/lib/rateLimit";
import { getWhatsAppHref } from "@/lib/site";
import { getContent } from "@/server/content";
import { getPublishedMembershipPlans } from "@/server/membership-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

export async function POST(request: Request) {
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

  const ip = getClientIp(request.headers);
  const limit = rateLimit(`leads:${ip}`, RATE_LIMIT, RATE_WINDOW_MS);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many requests. Please try again in a few minutes." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return json({ ok: false, message: "Send the form again." }, 400);
  }

  // Bots that fill the hidden field get a normal-looking success and no write.
  const honeypot =
    raw && typeof raw === "object" && typeof (raw as { website?: unknown }).website === "string"
      ? ((raw as { website: string }).website ?? "")
      : "";
  if (honeypot.trim() !== "") {
    return json({ ok: true });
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
    const existing = await leads.findOne({
      phone: input.phone,
      interest: input.interest,
      createdAt: { $gte: cutoff },
    });

    if (existing) {
      return json({ ok: true, duplicate: true });
    }

    await leads.insertOne({
      name: input.name,
      phone: input.phone,
      ...(input.email ? { email: input.email } : {}),
      interest: input.interest,
      ...(input.message ? { message: input.message } : {}),
      createdAt: new Date(),
    });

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
        message:
          "We could not save your request right now. Please try again later.",
      },
      503,
    );
  }
}
