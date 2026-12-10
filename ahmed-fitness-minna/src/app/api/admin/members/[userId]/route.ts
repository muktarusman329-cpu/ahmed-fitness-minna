import { NextResponse } from "next/server";
import { memberProfilePatchSchema } from "@/config/people-schema";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import {
  getMemberProfileForActor,
  updateMemberProfileForActor,
} from "@/server/member-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ userId: string }> };

function isAdminRole(role: string): boolean {
  return role === "Owner" || role === "Administrator";
}

export async function GET(request: Request, context: RouteContext) {
  const authorization = await requireApiPermission(request.headers, "members:read");
  if ("response" in authorization) return authorization.response;
  if (!isAdminRole(authorization.actor.role)) {
    return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
  }

  const { userId } = await context.params;
  try {
    const member = await getMemberProfileForActor(authorization.actor, userId);
    if (!member) {
      return NextResponse.json({ ok: false, message: "Member record not found." }, { status: 404 });
    }
    return NextResponse.json({ member }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Member record could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Member records are temporarily unavailable." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const authorization = await requireApiPermission(request.headers, "members:update");
  if ("response" in authorization) return authorization.response;
  if (!isAdminRole(authorization.actor.role)) {
    return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
  }
  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "member-profile-update",
    30,
    15 * 60 * 1000,
    "Member profile updates are temporarily unavailable.",
    "Too many profile updates. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }
  const parsed = memberProfilePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Review the member profile fields and try again." },
      { status: 400 },
    );
  }

  const { userId } = await context.params;
  try {
    await updateMemberProfileForActor(
      authorization.actor,
      userId,
      parsed.data,
    );
    return NextResponse.json({ ok: true, message: "Member profile saved." }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message.includes("could not be found") ? 404 : message.includes("permission") ? 403 : 503;
    console.error(
      "Member profile update failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          status === 404
            ? "Member record not found."
            : status === 403
              ? "You do not have permission."
              : "Member profile could not be saved.",
      },
      { status },
    );
  }
}
