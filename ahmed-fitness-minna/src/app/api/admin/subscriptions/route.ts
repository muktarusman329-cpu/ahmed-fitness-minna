import { NextResponse } from "next/server";
import { subscriptionQuerySchema } from "@/config/membership-schema";
import { requireApiPermission } from "@/server/authz";
import { getAdminSubscriptions } from "@/server/membership-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiPermission(request.headers, "subscriptions:read");
  if ("response" in authorization) return authorization.response;
  const query = subscriptionQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );
  if (!query.success) {
    return NextResponse.json({ ok: false, message: "Invalid subscription filters." }, { status: 400 });
  }
  try {
    const result = await getAdminSubscriptions(authorization.actor, query.data);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error(
      "Subscription directory could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json({ ok: false, message: "Subscription records are unavailable." }, { status: 503 });
  }
}
