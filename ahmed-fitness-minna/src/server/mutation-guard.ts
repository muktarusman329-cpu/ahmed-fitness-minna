import "server-only";
import { NextResponse } from "next/server";
import { hasTrustedMutationOrigin } from "@/server/authz";
import { checkSharedRateLimit } from "@/server/shared-rate-limit";

export async function guardSensitiveMutation(
  request: Request,
  actorUserId: string,
  scope: string,
  limit: number,
  windowMs: number,
  unavailableMessage: string,
  throttledMessage: string,
): Promise<NextResponse | null> {
  if (!hasTrustedMutationOrigin(request.headers)) {
    return NextResponse.json({ ok: false, message: "Untrusted request origin." }, { status: 403 });
  }

  try {
    const result = await checkSharedRateLimit(scope, actorUserId, limit, windowMs);
    if (!result.allowed) {
      return NextResponse.json(
        { ok: false, message: throttledMessage },
        { status: 429, headers: { "Retry-After": String(result.retryAfterSeconds) } },
      );
    }
  } catch (error) {
    console.error(
      "Shared mutation rate-limit store unavailable:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json({ ok: false, message: unavailableMessage }, { status: 503 });
  }

  return null;
}
