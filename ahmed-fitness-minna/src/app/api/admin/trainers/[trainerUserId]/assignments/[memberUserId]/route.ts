import { NextResponse } from "next/server";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { removeTrainerAssignment } from "@/server/trainer-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ trainerUserId: string; memberUserId: string }> };

export async function DELETE(request: Request, context: RouteContext) {
  const authorization = await requireApiPermission(request.headers, "assignments:manage");
  if ("response" in authorization) return authorization.response;
  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "trainer-assignment-remove",
    30,
    15 * 60 * 1000,
    "Trainer assignments are temporarily unavailable.",
    "Too many assignment changes. Try again later.",
  );
  if (guard) return guard;

  const { trainerUserId, memberUserId } = await context.params;
  try {
    await removeTrainerAssignment(authorization.actor, trainerUserId, memberUserId);
    return NextResponse.json({ ok: true, message: "Trainer assignment removed." }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message.includes("permission") ? 403 : message.includes("could not be found") ? 404 : 503;
    console.error(
      "Trainer assignment removal failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          status === 403
            ? "You do not have permission."
            : status === 404
              ? "Active trainer assignment not found."
              : "Trainer assignment could not be removed.",
      },
      { status },
    );
  }
}
