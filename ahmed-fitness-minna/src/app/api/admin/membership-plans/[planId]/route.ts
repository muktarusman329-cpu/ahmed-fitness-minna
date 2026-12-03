import { NextResponse } from "next/server";
import { membershipPlanInputSchema } from "@/config/membership-schema";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { updateMembershipPlan } from "@/server/membership-service";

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
    "membership-plan-update",
    30,
    15 * 60 * 1000,
    "Plan management is temporarily unavailable.",
    "Too many plan changes. Try again later.",
  );
  if (guard) return guard;

  const { planId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }
  const parsed = membershipPlanInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Review the plan name, price, duration and benefits." },
      { status: 400 },
    );
  }
  try {
    await updateMembershipPlan(authorization.actor, planId, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("not found") || message.includes("archived")) {
      return NextResponse.json({ ok: false, message }, { status: 404 });
    }
    console.error("Membership plan update failed:", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ ok: false, message: "Membership plan could not be updated." }, { status: 503 });
  }
}
