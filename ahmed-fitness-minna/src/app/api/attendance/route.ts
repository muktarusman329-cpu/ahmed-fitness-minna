import { NextResponse } from "next/server";
import { attendanceDirectoryQuerySchema } from "@/config/attendance-schema";
import { requireApiPermission } from "@/server/authz";
import { getAttendanceDirectory } from "@/server/attendance-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiPermission(request.headers, "attendance:verify");
  if ("response" in authorization) return authorization.response;
  if (!["Owner", "Administrator", "Reception"].includes(authorization.actor.role)) {
    return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
  }

  const query = attendanceDirectoryQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );
  if (!query.success) {
    return NextResponse.json({ ok: false, message: "Invalid attendance filters." }, { status: 400 });
  }

  try {
    const result = await getAttendanceDirectory(authorization.actor, query.data);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Attendance records could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Attendance records are temporarily unavailable." },
      { status: 503 },
    );
  }
}
