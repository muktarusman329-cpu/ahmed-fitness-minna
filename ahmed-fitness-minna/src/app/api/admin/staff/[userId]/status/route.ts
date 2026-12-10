import { NextResponse } from "next/server";
import { staffAccountStatusSchema } from "@/config/people-schema";
import { requireApiRole } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { setStaffAccountStatus } from "@/server/staff-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ userId: string }> };

/**
 * Withdrawing a staff account is the Owner's decision alone: a suspended account
 * loses its sessions in the same call, so a receptionist standing at the desk
 * cannot keep recording attendance after this returns.
 */
export async function PATCH(request: Request, context: RouteContext) {
  const authorization = await requireApiRole(request.headers, "Owner");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "staff-account-status",
    10,
    15 * 60 * 1000,
    "Staff account changes are temporarily unavailable.",
    "Too many account changes. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }
  const parsed = staffAccountStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Choose whether the account should be active or suspended." },
      { status: 400 },
    );
  }

  const { userId } = await context.params;
  const suspended = parsed.data.status === "suspended";
  try {
    await setStaffAccountStatus(authorization.actor, userId, suspended);
    return NextResponse.json(
      {
        ok: true,
        message: suspended
          ? "Staff account suspended. They can no longer sign in."
          : "Staff account reactivated. They can sign in again.",
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    console.error(
      "Staff account status change failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message: message.includes("could not be found")
          ? "Staff account not found."
          : message.includes("Only the owner")
            ? "Only the owner of this gym can change a staff account."
            : message.includes("own account")
              ? "You cannot change your own account status."
              : "The staff account status could not be changed.",
      },
      { status: message.includes("could not be found") ? 404 : 400 },
    );
  }
}
