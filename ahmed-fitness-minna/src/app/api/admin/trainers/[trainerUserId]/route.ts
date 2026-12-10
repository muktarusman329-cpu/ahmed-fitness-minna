import { NextResponse } from "next/server";
import { trainerProfileInputSchema } from "@/config/people-schema";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { updateTrainerProfile } from "@/server/trainer-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ trainerUserId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const authorization = await requireApiPermission(request.headers, "trainers:write");
  if ("response" in authorization) return authorization.response;
  if (!["Owner", "Administrator"].includes(authorization.actor.role)) {
    return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
  }
  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "trainer-profile-update",
    30,
    15 * 60 * 1000,
    "Trainer profile updates are temporarily unavailable.",
    "Too many trainer profile changes. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }
  const parsed = trainerProfileInputSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Review the trainer profile fields and try again." },
      { status: 400 },
    );
  }

  const { trainerUserId } = await context.params;
  try {
    await updateTrainerProfile(authorization.actor, trainerUserId, parsed.data);
    return NextResponse.json({ ok: true, message: "Trainer profile saved." }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message.includes("could not be found") ? 404 : message.includes("permission") ? 403 : 503;
    console.error(
      "Trainer profile update failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          status === 404
            ? "Trainer profile not found."
            : status === 403
              ? "You do not have permission."
              : "Trainer profile could not be saved.",
      },
      { status },
    );
  }
}
