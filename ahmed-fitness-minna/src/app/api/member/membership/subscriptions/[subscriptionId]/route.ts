import { NextResponse } from "next/server";
import { requireApiRole } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { cancelMemberSubscription } from "@/server/membership-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ subscriptionId: string }> },
) {
  const authorization = await requireApiRole(request.headers, "Member");
  if ("response" in authorization) return authorization.response;
  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "member-subscription-cancel",
    5,
    15 * 60 * 1000,
    "Subscription cancellation is temporarily unavailable.",
    "Too many cancellation requests. Try again later.",
  );
  if (guard) return guard;
  const { subscriptionId } = await context.params;
  try {
    await cancelMemberSubscription(authorization.actor, subscriptionId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("not found") || message.includes("Current subscription")) {
      return NextResponse.json({ ok: false, message: "Current subscription not found." }, { status: 404 });
    }
    console.error(
      "Member subscription cancellation failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Subscription cancellation could not be completed." },
      { status: 503 },
    );
  }
}
