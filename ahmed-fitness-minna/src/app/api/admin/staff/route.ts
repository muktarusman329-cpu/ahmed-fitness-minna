import { NextResponse } from "next/server";
import { z } from "zod";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { requireApiPermission, requireApiRole } from "@/server/authz";
import {
  AUTH_PERMISSIONS,
  STAFF_PROVISIONING_ROLES,
  type AuthPermission,
} from "@/server/identity";
import { provisionUser } from "@/server/provisioning";
import { getStaffDirectory } from "@/server/staff-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  role: z.enum(STAFF_PROVISIONING_ROLES),
  permissions: z.array(z.enum(AUTH_PERMISSIONS)).max(AUTH_PERMISSIONS.length).optional(),
});

export async function GET(request: Request) {
  const authorization = await requireApiPermission(request.headers, "staff:read");
  if ("response" in authorization) return authorization.response;

  try {
    const staff = await getStaffDirectory(authorization.actor);
    return NextResponse.json({ staff }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Staff directory could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Staff records are temporarily unavailable." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  const authorization = await requireApiRole(request.headers, "Owner");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "staff-provision",
    5,
    15 * 60 * 1000,
    "Staff invitations are temporarily unavailable.",
    "Too many staff invitations. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Enter a valid name, email and staff role." },
      { status: 400 },
    );
  }

  const permissions: AuthPermission[] =
    parsed.data.role === "Administrator" ? (parsed.data.permissions ?? []) : [];

  try {
    await provisionUser({
      name: parsed.data.name,
      email: parsed.data.email,
      role: parsed.data.role,
      permissions,
      actorUserId: authorization.actor.userId,
    });
    return NextResponse.json({ ok: true, message: "Staff invitation sent." }, { status: 201 });
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    const isDuplicate = reason === "An account already exists for this email address.";
    const undelivered = reason.includes("could not be delivered");
    console.error(
      "Staff account provisioning failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message: isDuplicate
          ? reason
          : undelivered
            ? "The staff account was created, but the activation email could not be delivered. Send the invitation again from the staff list."
            : "We could not create the staff account. Check email delivery and try again.",
      },
      { status: isDuplicate ? 409 : 503 },
    );
  }
}
