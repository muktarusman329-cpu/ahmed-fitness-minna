import { NextResponse } from "next/server";
import { requireApiRole } from "@/server/authz";
import { getMemberMembershipData } from "@/server/membership-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiRole(request.headers, "Member");
  if ("response" in authorization) return authorization.response;
  try {
    const result = await getMemberMembershipData(authorization.actor);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error(
      "Member membership data could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json({ ok: false, message: "Membership information is unavailable." }, { status: 503 });
  }
}
