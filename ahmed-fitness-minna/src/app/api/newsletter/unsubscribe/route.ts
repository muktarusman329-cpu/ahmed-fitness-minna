import { NextResponse } from "next/server";
import { ZodError, z } from "zod";
import { normalizeNewsletterEmail } from "@/lib/newsletter";
import { declaredLengthExceeds, readJsonBodyWithLimit } from "@/lib/request-body";
import { hasTrustedMutationOrigin } from "@/server/authz";
import { unsubscribeFromNewsletter } from "@/server/newsletter";
import { getPublicVisitorKey } from "@/server/public-rate-limit";
import { checkSharedRateLimit } from "@/server/shared-rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 4 * 1024;
const GLOBAL_RATE_LIMIT = 100;

const unsubscribeSchema = z.object({
  email: z.string().trim().email().max(254),
  token: z.string().trim().regex(/^[0-9a-f]{64}$/i),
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
      "newsletter-unsubscribe",
      visitor.subject,
      10,
      10 * 60 * 1000,
    );
    if (!limit.allowed) {
      return NextResponse.json(
        { ok: false, message: "Too many attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
      );
    }
    if (!visitor.attributed) {
      const globalLimit = await checkSharedRateLimit(
        "newsletter-unsubscribe-global",
        "global",
        GLOBAL_RATE_LIMIT,
        10 * 60 * 1000,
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
      { ok: false, message: "Unsubscribe is temporarily unavailable." },
      503,
    );
  }

  const body = await readJsonBodyWithLimit(request, MAX_BODY_BYTES);
  if (!body.ok) {
    return json({ ok: false, message: "Send the form again." }, 400);
  }

  try {
    const parsed = unsubscribeSchema.parse(body.value);
    const result = await unsubscribeFromNewsletter(
      normalizeNewsletterEmail(parsed.email),
      parsed.token,
    );
    if (!result.ok) {
      return json({ ok: false, message: "This unsubscribe link is not valid." }, 400);
    }
    return json({ ok: true, message: "You have been unsubscribed." });
  } catch (error) {
    if (error instanceof ZodError) {
      return json({ ok: false, message: "This unsubscribe link is not valid." }, 400);
    }
    console.error(
      "Newsletter unsubscribe failed:",
      error instanceof Error ? error.message : "unknown database error",
    );
    return json(
      { ok: false, message: "We could not update that subscription. Please try again." },
      503,
    );
  }
}
