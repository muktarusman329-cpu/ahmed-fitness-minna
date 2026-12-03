import { NextResponse } from "next/server";
import { membershipPassMutationSchema } from "@/config/attendance-schema";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { requireApiRole } from "@/server/authz";
import {
  getMemberMembershipPass,
  issueOrRotateMemberPass,
} from "@/server/attendance-service";
import { readBoundedJson } from "@/server/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiRole(request.headers, "Member");
  if ("response" in authorization) return authorization.response;

  try {
    const pass = await getMemberMembershipPass(authorization.actor);
    return NextResponse.json(pass, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Member QR pass could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "The membership pass is temporarily unavailable." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  const authorization = await requireApiRole(request.headers, "Member");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "member-attendance-pass",
    5,
    15 * 60 * 1000,
    "Membership pass management is temporarily unavailable.",
    "Too many pass requests. Try again later.",
  );
  if (guard) return guard;

  const body = await readBoundedJson(request, 1024);
  if (!body.ok) {
    return NextResponse.json({ ok: false, message: body.message }, { status: body.status });
  }
  const parsed = membershipPassMutationSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Invalid membership pass request." }, { status: 400 });
  }

  try {
    const pass = await issueOrRotateMemberPass(authorization.actor, parsed.data.rotate);
    return NextResponse.json(pass, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Member QR pass could not be issued:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "The membership pass could not be issued." },
      { status: 503 },
    );
  }
}
