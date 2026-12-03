import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { setSubscriptionAdministrativeStatus } from "@/server/membership-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({ action: z.enum(["suspend", "reactivate", "cancel"]) }).strict();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ subscriptionId: string }> },
) {
  const authorization = await requireApiPermission(request.headers, "subscriptions:manage");
  if ("response" in authorization) return authorization.response;
  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "subscription-status",
    20,
    15 * 60 * 1000,
    "Subscription management is temporarily unavailable.",
    "Too many subscription changes. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Choose a valid subscription action." }, { status: 400 });
  }
  const { subscriptionId } = await context.params;
  try {
    await setSubscriptionAdministrativeStatus(
      authorization.actor,
      subscriptionId,
      parsed.data.action,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("not found")) {
      return NextResponse.json({ ok: false, message }, { status: 404 });
    }
    if (message.includes("cannot make")) {
      return NextResponse.json({ ok: false, message }, { status: 409 });
    }
    console.error("Subscription status update failed:", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ ok: false, message: "Subscription status could not be changed." }, { status: 503 });
  }
}
