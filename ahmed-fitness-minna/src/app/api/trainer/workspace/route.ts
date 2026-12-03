import { NextResponse } from "next/server";
import { requireApiRole } from "@/server/authz";
import { getTrainerWorkspace } from "@/server/trainer-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiRole(request.headers, "Trainer");
  if ("response" in authorization) return authorization.response;

  try {
    const workspace = await getTrainerWorkspace(authorization.actor);
    return NextResponse.json(workspace, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Trainer workspace could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Trainer workspace is temporarily unavailable." },
      { status: 503 },
    );
  }
}
