import { NextResponse } from "next/server";
import { requireApiRole } from "@/server/authz";
import { getMemberAttendanceHistory } from "@/server/attendance-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiRole(request.headers, "Member");
  if ("response" in authorization) return authorization.response;

  try {
    const records = await getMemberAttendanceHistory(authorization.actor);
    return NextResponse.json(records, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Member attendance history could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Attendance history is temporarily unavailable." },
      { status: 503 },
    );
  }
}
