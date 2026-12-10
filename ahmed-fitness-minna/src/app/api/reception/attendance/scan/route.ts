import { NextResponse } from "next/server";
import { attendanceScanSchema } from "@/config/attendance-schema";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import {
  checkInWithMembershipPass,
  getConfiguredAttendanceFacilityId,
  MembershipPassNotFoundError,
} from "@/server/attendance-service";
import { readBoundedJson } from "@/server/request-body";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const authorization = await requireApiPermission(request.headers, "attendance:verify");
  if ("response" in authorization) return authorization.response;
  if (!["Owner", "Administrator", "Reception"].includes(authorization.actor.role)) {
    return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
  }

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "attendance-qr-scan",
    60,
    15 * 60 * 1000,
    "Attendance verification is temporarily unavailable.",
    "Too many scans. Try again later.",
  );
  if (guard) return guard;

  const body = await readBoundedJson(request, 2048);
  if (!body.ok) {
    return NextResponse.json({ ok: false, message: body.message }, { status: body.status });
  }
  const parsed = attendanceScanSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Enter a valid membership QR pass." }, { status: 400 });
  }

  try {
    const result = await checkInWithMembershipPass(authorization.actor, {
      ...parsed.data,
      facilityId: getConfiguredAttendanceFacilityId(),
    });
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof MembershipPassNotFoundError) {
      return NextResponse.json({ ok: false, message: "Membership pass not recognized." }, { status: 404 });
    }
    console.error(
      "QR attendance verification failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Attendance verification is temporarily unavailable." },
      { status: 503 },
    );
  }
}
