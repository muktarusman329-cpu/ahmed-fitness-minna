import { NextResponse } from "next/server";
import { ZodError, z } from "zod";
import { NEWSLETTER_CONFIRM_TOKEN_PATTERN } from "@/lib/newsletter";
import { declaredLengthExceeds, readJsonBodyWithLimit } from "@/lib/request-body";
import { hasTrustedMutationOrigin } from "@/server/authz";
import { confirmNewsletterSubscription } from "@/server/newsletter";
import { getPublicVisitorKey } from "@/server/public-rate-limit";
import { checkSharedRateLimit } from "@/server/shared-rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 4 * 1024;
const RATE_LIMIT = 10;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const GLOBAL_RATE_LIMIT = 100;

const confirmSchema = z.object({
  token: z.string().trim().regex(NEWSLETTER_CONFIRM_TOKEN_PATTERN),
});

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status });
}

export async function POST(request: Request) {
  if (!hasTrustedMutationOrigin(request.headers)) {
    return json({ ok: false, message: "Untrusted request origin." }, 403);
  }
  if (declaredLengthExceeds(request.headers, MAX_BODY_BYTES)) {
    return json({ ok: false, message: "That request is too large." }, 413);
  }

  const visitor = getPublicVisitorKey(request.headers);
  try {
    const limit = await checkSharedRateLimit(
      "newsletter-confirm",
      visitor.subject,
      RATE_LIMIT,
      RATE_WINDOW_MS,
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { ok: false, message: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
      );
    }
    if (!visitor.attributed) {
      const globalLimit = await checkSharedRateLimit(
        "newsletter-confirm-global",
        "global",
        GLOBAL_RATE_LIMIT,
        RATE_WINDOW_MS,
      );
      if (!globalLimit.allowed) {
        return NextResponse.json(
          { ok: false, message: "Too many attempts. Please try again later." },
          {
            status: 429,
            headers: { "Retry-After": String(globalLimit.retryAfterSeconds) },
          },
        );
      }
    }
  } catch {
    return json(
      { ok: false, message: "Confirmation is temporarily unavailable." },
      503,
    );
  }

  const body = await readJsonBodyWithLimit(request, MAX_BODY_BYTES);
  if (!body.ok) {
    return json({ ok: false, message: "Send the form again." }, 400);
  }

  try {
    const parsed = confirmSchema.parse(body.value);
    const confirmed = await confirmNewsletterSubscription(parsed.token);
    if (!confirmed) {
      return json(
        {
          ok: false,
          message: "This confirmation link is not valid or has expired. Request a new one from the website.",
        },
        400,
      );
    }
    return json({ ok: true, message: "Your subscription is confirmed." });
  } catch (error) {
    if (error instanceof ZodError) {
      return json(
        { ok: false, message: "This confirmation link is not valid." },
        400,
      );
    }
    console.error(
      "Newsletter confirmation failed:",
      error instanceof Error ? error.message : "unknown database error",
    );
    return json(
      { ok: false, message: "We could not confirm that subscription. Please try again." },
      503,
    );
  }
}
