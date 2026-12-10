import { NextResponse } from "next/server";
import { z } from "zod";
import { memberDirectoryQuerySchema, memberProfileInputSchema } from "@/config/people-schema";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { provisionUser } from "@/server/provisioning";
import { requireApiPermission } from "@/server/authz";
import {
  getMemberDirectory,
  saveMemberProfile,
} from "@/server/member-management";
import { writeAuditEntry } from "@/server/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  profile: memberProfileInputSchema.optional(),
});

export async function GET(request: Request) {
  const authorization = await requireApiPermission(request.headers, "members:read");
  if ("response" in authorization) return authorization.response;
  if (!["Owner", "Administrator"].includes(authorization.actor.role)) {
    return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
  }

  const url = new URL(request.url);
  const parsedQuery = memberDirectoryQuerySchema.safeParse(
    Object.fromEntries(url.searchParams.entries()),
  );
  if (!parsedQuery.success) {
    return NextResponse.json({ ok: false, message: "Invalid member search filters." }, { status: 400 });
  }

  try {
    const result = await getMemberDirectory(authorization.actor, parsedQuery.data);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Member directory could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Member records are temporarily unavailable." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  const authorization = await requireApiPermission(request.headers, "members:create");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "member-provision",
    10,
    15 * 60 * 1000,
    "Account invitations are temporarily unavailable.",
    "Too many account invitations. Try again later.",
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
      { ok: false, message: "Enter a valid name and email address." },
      { status: 400 },
    );
  }

  let userId: string;
  try {
    ({ userId } = await provisionUser({
      ...parsed.data,
      role: "Member",
      actorUserId: authorization.actor.userId,
    }));
  } catch (error) {
    const message =
      error instanceof Error && error.message === "An account already exists for this email address."
        ? error.message
        : "We could not create the member account. Check email delivery and try again.";
    console.error(
      "Member account provisioning failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message },
      { status: message.startsWith("An account") ? 409 : 503 },
    );
  }

  const profile = parsed.data.profile ?? {
    fullName: parsed.data.name,
    phone: "",
    dateOfBirth: "",
    address: "",
    emergencyContact: { name: "", relationship: "", phone: "" },
    profilePhotoPath: "",
  };
  try {
    await writeAuditEntry({
      actorUserId: authorization.actor.userId,
      targetUserId: userId,
      action: "member.profile.create.attempted",
      changedSections: Object.keys(profile),
    });
  } catch (error) {
    console.error(
      "Member profile creation could not be audited:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message: "The member account exists, but profile creation must be retried.",
      },
      { status: 503 },
    );
  }

  let memberProfile: Awaited<ReturnType<typeof saveMemberProfile>>;
  try {
    memberProfile = await saveMemberProfile(
      userId,
      profile,
      authorization.actor.userId,
    );
  } catch (error) {
    try {
      await writeAuditEntry({
        actorUserId: authorization.actor.userId,
        targetUserId: userId,
        action: "member.profile.create.failed",
        changedSections: Object.keys(profile),
      });
    } catch (auditError) {
      console.error(
        "Member profile failure could not be audited:",
        auditError instanceof Error ? auditError.name : "UnknownError",
      );
    }
    console.error(
      "Member profile creation failed after account provisioning:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          "The member account exists, but its profile needs retrying. Re-submit the invitation safely.",
      },
      { status: 503 },
    );
  }

  try {
    await writeAuditEntry({
      actorUserId: authorization.actor.userId,
      targetUserId: userId,
      action: "member.profile.create.succeeded",
      changedSections: Object.keys(profile),
    });
  } catch (error) {
    console.error(
      "Member profile success audit could not be written:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message: "The member profile was saved, but its audit confirmation is unavailable.",
        member: { userId, memberNumber: memberProfile.memberNumber },
      },
      { status: 503 },
    );
  }

  return NextResponse.json(
    {
      ok: true,
      message: "Member invitation sent.",
      member: { userId, memberNumber: memberProfile.memberNumber },
    },
    { status: 201 },
  );
}
