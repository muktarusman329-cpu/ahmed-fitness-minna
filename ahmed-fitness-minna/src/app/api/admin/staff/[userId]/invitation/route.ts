import { NextResponse } from "next/server";
import { requireApiRole } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { resendStaffInvitation } from "@/server/staff-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ userId: string }> };

/**
 * The Owner's recovery path when an invitation lapses or never arrived. A fresh
 * invitation replaces the old one — the earlier link stops working for an account
 * that is still unactivated, so at most one activation is live per person.
 */
export async function POST(request: Request, context: RouteContext) {
  const authorization = await requireApiRole(request.headers, "Owner");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "staff-invitation-resend",
    5,
    15 * 60 * 1000,
    "Staff invitations are temporarily unavailable.",
    "Too many invitations were sent. Try again later.",
  );
  if (guard) return guard;

  const { userId } = await context.params;
  try {
    const invitation = await resendStaffInvitation(authorization.actor, userId);
    return NextResponse.json(
      {
        ok: true,
        message: "A new activation invitation has been sent.",
        expiresAt: invitation.expiresAt,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.name : "UnknownError";
    console.error("Staff invitation resend failed:", message);
    const reason = error instanceof Error ? error.message : "";
    const undelivered = reason.includes("could not be delivered");
    const status = reason.includes("could not be found")
      ? 404
      : reason.includes("Only the owner")
        ? 403
        : reason.includes("already activated")
          ? 409
          : reason.includes("not active")
            ? 409
            : undelivered
              ? 503
              : 400;
    return NextResponse.json(
      {
        ok: false,
        message:
          status === 404
            ? "Staff account not found."
            : status === 403
              ? "Only the owner of this gym can send a staff invitation."
              : reason.includes("already activated")
                ? "This account is already activated. Ask the person to use “Forgot password?”."
                : reason.includes("not active")
                  ? "Reactivate the account before sending an invitation."
                  : reason.includes("Your own account")
                    ? "Your own account is already active."
                    : undelivered
                      ? "The activation email could not be delivered. Try again shortly."
                      : "The invitation could not be sent. Try again shortly.",
      },
      { status },
    );
  }
}
