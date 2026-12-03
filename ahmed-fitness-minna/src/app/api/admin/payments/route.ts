import { NextResponse } from "next/server";
import { paymentQuerySchema } from "@/config/membership-schema";
import { requireApiPermission } from "@/server/authz";
import { getAdminPayments } from "@/server/membership-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiPermission(request.headers, "payments:read");
  if ("response" in authorization) return authorization.response;
  const query = paymentQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );
  if (!query.success) {
    return NextResponse.json({ ok: false, message: "Invalid payment filters." }, { status: 400 });
  }
  try {
    const result = await getAdminPayments(authorization.actor, query.data);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error(
      "Payment history could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json({ ok: false, message: "Payment history is unavailable." }, { status: 503 });
  }
}
