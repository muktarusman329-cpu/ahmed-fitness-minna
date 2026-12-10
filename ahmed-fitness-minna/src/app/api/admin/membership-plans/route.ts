import { NextResponse } from "next/server";
import {
  membershipPlanInputSchema,
  membershipPlanQuerySchema,
} from "@/config/membership-schema";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import {
  createMembershipPlan,
  getMembershipPlanDirectory,
} from "@/server/membership-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiPermission(request.headers, "membership-plans:read");
  if ("response" in authorization) return authorization.response;
  const query = membershipPlanQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );
  if (!query.success) {
    return NextResponse.json({ ok: false, message: "Invalid membership plan filters." }, { status: 400 });
  }
  try {
    const result = await getMembershipPlanDirectory(authorization.actor, query.data);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error(
      "Membership plans could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json({ ok: false, message: "Membership plans are unavailable." }, { status: 503 });
  }
}

export async function POST(request: Request) {
  const authorization = await requireApiPermission(request.headers, "membership-plans:write");
  if ("response" in authorization) return authorization.response;
  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "membership-plan-create",
    20,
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
  const parsed = membershipPlanInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Review the plan name, price, duration and benefits." },
      { status: 400 },
    );
  }
  try {
    const id = await createMembershipPlan(authorization.actor, parsed.data);
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    console.error(
      "Membership plan could not be created:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json({ ok: false, message: "Membership plan could not be saved." }, { status: 503 });
  }
}
