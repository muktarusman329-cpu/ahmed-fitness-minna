import { NextResponse } from "next/server";
import { requireApiRole } from "@/server/authz";
import { getMemberProfileForActor } from "@/server/member-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ userId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const authorization = await requireApiRole(request.headers, "Trainer");
  if ("response" in authorization) return authorization.response;

  const { userId } = await context.params;
  try {
    const member = await getMemberProfileForActor(authorization.actor, userId);
    if (!member) {
      return NextResponse.json({ ok: false, message: "Assigned member not found." }, { status: 404 });
    }
    return NextResponse.json({ member }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Assigned member record could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Assigned member records are temporarily unavailable." },
      { status: 503 },
    );
  }
}
