import { NextResponse } from "next/server";
import { memberProfilePatchSchema } from "@/config/people-schema";
import { requireApiRole } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import {
  getMemberProfileForActor,
  updateMemberProfileForActor,
} from "@/server/member-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiRole(request.headers, "Member");
  if ("response" in authorization) return authorization.response;

  try {
    const member = await getMemberProfileForActor(
      authorization.actor,
      authorization.actor.userId,
    );
    if (!member) {
      return NextResponse.json({ ok: false, message: "Member profile not found." }, { status: 404 });
    }
    return NextResponse.json({ member }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Member profile could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Your profile is temporarily unavailable." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: Request) {
  const authorization = await requireApiRole(request.headers, "Member");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "member-self-profile",
    20,
    15 * 60 * 1000,
    "Profile updates are temporarily unavailable.",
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
      { ok: false, message: "Review your profile fields and try again." },
      { status: 400 },
    );
  }

  try {
    await updateMemberProfileForActor(
      authorization.actor,
      authorization.actor.userId,
      parsed.data,
    );
    return NextResponse.json({ ok: true, message: "Your profile was saved." }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Member self-service profile update failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Your profile could not be saved." },
      { status: 503 },
    );
  }
}
