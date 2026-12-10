import { NextResponse } from "next/server";
import { staffPermissionsSchema } from "@/config/people-schema";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { updateStaffPermissions } from "@/server/staff-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ userId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const authorization = await requireApiPermission(request.headers, "staff:write");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "staff-permission-update",
    20,
    15 * 60 * 1000,
    "Staff permission updates are temporarily unavailable.",
    "Too many permission changes. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }
  const parsed = staffPermissionsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Select supported staff permissions." },
      { status: 400 },
    );
  }

  const { userId } = await context.params;
  try {
    await updateStaffPermissions(authorization.actor, userId, parsed.data.permissions);
    return NextResponse.json(
      { ok: true, message: "Staff permissions saved." },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message.includes("could not be found") ? 404 : message.includes("permission") ? 403 : 400;
    console.error(
      "Staff permission update failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          status === 404
            ? "Staff account not found."
            : status === 403
              ? "You do not have permission to grant those permissions."
              : message.includes("your own permissions")
                ? "You cannot change your own permissions."
                : "Staff permissions could not be saved.",
      },
      { status },
    );
  }
}
