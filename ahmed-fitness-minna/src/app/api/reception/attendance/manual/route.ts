import { NextResponse } from "next/server";
import { attendanceManualCheckInSchema } from "@/config/attendance-schema";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import {
  checkInMemberByNumber,
  getConfiguredAttendanceFacilityId,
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
    "attendance-manual-checkin",
    30,
    15 * 60 * 1000,
    "Attendance verification is temporarily unavailable.",
    "Too many manual lookups. Try again later.",
  );
  if (guard) return guard;

  const body = await readBoundedJson(request, 1024);
  if (!body.ok) {
    return NextResponse.json({ ok: false, message: body.message }, { status: body.status });
  }
  const parsed = attendanceManualCheckInSchema.safeParse(body.value);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Enter a valid member number." }, { status: 400 });
  }

  try {
    const result = await checkInMemberByNumber(authorization.actor, {
      ...parsed.data,
      facilityId: getConfiguredAttendanceFacilityId(),
    });
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Manual attendance verification failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Attendance verification is temporarily unavailable." },
      { status: 503 },
    );
  }
}
