import { NextResponse } from "next/server";
import { membershipPlanStatusSchema } from "@/config/membership-schema";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { setMembershipPlanStatus } from "@/server/membership-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ planId: string }> },
) {
  const authorization = await requireApiPermission(request.headers, "membership-plans:write");
  if ("response" in authorization) return authorization.response;
  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "membership-plan-status",
    30,
    15 * 60 * 1000,
    "Plan management is temporarily unavailable.",
    "Too many plan changes. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }
  const parsed = membershipPlanStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Choose a valid plan status." }, { status: 400 });
  }
  const { planId } = await context.params;
  try {
    await setMembershipPlanStatus(authorization.actor, planId, parsed.data.status);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("not found")) {
      return NextResponse.json({ ok: false, message }, { status: 404 });
    }
    if (message.includes("cannot be republished")) {
      return NextResponse.json({ ok: false, message }, { status: 409 });
    }
    console.error("Membership plan status update failed:", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ ok: false, message: "Membership plan status could not be changed." }, { status: 503 });
  }
}
