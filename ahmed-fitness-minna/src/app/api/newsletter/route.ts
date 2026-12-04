import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { fieldErrors, getClientIp } from "@/lib/leads";
import { NEWSLETTER_MAX_BODY_BYTES } from "@/lib/newsletter";
import {
  declaredLengthExceeds,
  readJsonBodyWithLimit,
} from "@/lib/request-body";
import { subscribeToNewsletter } from "@/server/newsletter";
import { checkSharedRateLimit } from "@/server/shared-rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RATE_LIMIT = 3;
const RATE_WINDOW_MS = 10 * 60 * 1000;

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

export async function POST(request: Request) {
  if (declaredLengthExceeds(request.headers, NEWSLETTER_MAX_BODY_BYTES)) {
    return json({ ok: false, message: "That request is too large." }, 413);
  }

  const ip = getClientIp(request.headers);
  try {
    const limit = await checkSharedRateLimit(
      "newsletter",
      ip,
      RATE_LIMIT,
      RATE_WINDOW_MS,
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { ok: false, message: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
      );
    }
  } catch {
    return json(
      { ok: false, message: "Newsletter signup is temporarily unavailable." },
      503,
    );
  }

  const body = await readJsonBodyWithLimit(request, NEWSLETTER_MAX_BODY_BYTES);
  if (!body.ok) {
    return json(
      {
        ok: false,
        message:
          body.reason === "too_large"
            ? "That request is too large."
            : "Send the form again.",
      },
      body.reason === "too_large" ? 413 : 400,
    );
  }

  const raw = body.value;
  const honeypot =
    raw && typeof raw === "object" && typeof (raw as { website?: unknown }).website === "string"
      ? ((raw as { website: string }).website ?? "")
      : "";
  if (honeypot.trim() !== "") {
    return json({ ok: true });
  }

  try {
    const result = await subscribeToNewsletter(raw, "website");
    return json({
      ok: true,
      duplicate: result.status === "duplicate",
      message:
        result.status === "duplicate"
          ? "This email is already subscribed."
          : "Subscription saved.",
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return json(
        {
          ok: false,
          message: "Check the highlighted fields and try again.",
          errors: fieldErrors(error),
        },
        400,
      );
    }
    console.error(
      "Newsletter signup failed:",
      error instanceof Error ? error.message : "unknown database error",
    );
    return json(
      { ok: false, message: "We could not save that subscription. Please try again." },
      503,
    );
  }
}
