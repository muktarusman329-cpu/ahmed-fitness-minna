import { NextResponse } from "next/server";
import { leadsToCsv } from "@/lib/csv";
import { getLeadsCollection } from "@/lib/mongodb";
import { requireApiPermission } from "@/server/authz";
import { createRequestId, recordSecurityAudit } from "@/server/security-audit";
import { checkSharedRateLimit } from "@/server/shared-rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const EXPORT_RATE_LIMIT = 3;
const EXPORT_RATE_WINDOW_MS = 15 * 60 * 1000;

export async function GET(request: Request) {
  const requestId = createRequestId();

  // The old static bearer token was retired. Export now uses the same session,
  // permission and MFA checks as every other admin API, and fails closed for
  // any integration that still sends only a bearer token.
  const auth = await requireApiPermission(request.headers, "leads:read");
  if ("response" in auth) {
    await recordSecurityAudit({
      action: "leads.export.failed",
      outcome: auth.response.status === 401 ? "failure" : "blocked",
      requestId,
      headers: request.headers,
    });
    return auth.response;
  }

  try {
    const limit = await checkSharedRateLimit(
      "leads-export",
      auth.actor.userId,
      EXPORT_RATE_LIMIT,
      EXPORT_RATE_WINDOW_MS,
    );
    if (!limit.allowed) {
      await recordSecurityAudit({
        action: "leads.export.failed",
        outcome: "blocked",
        requestId,
        actorUserId: auth.actor.userId,
        headers: request.headers,
      });
      return NextResponse.json(
        { message: "Too many exports. Please try again later." },
        {
          status: 429,
          headers: {
            "Retry-After": String(limit.retryAfterSeconds),
            "Cache-Control": "no-store",
          },
        },
      );
    }
  } catch (error) {
    console.error(
      "Lead export rate-limit store unavailable:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { message: "Export unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const leads = await getLeadsCollection();
    const rows = await leads.find({}).sort({ createdAt: -1 }).limit(5000).toArray();
    const csv = leadsToCsv(rows);
    const date = new Date().toISOString().slice(0, 10);

    await recordSecurityAudit({
      action: "leads.export.succeeded",
      outcome: "success",
      requestId,
      actorUserId: auth.actor.userId,
      headers: request.headers,
    });

    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="leads-${date}.csv"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(
      "Lead export failed:",
      error instanceof Error ? error.message : "unknown database error",
    );
    await recordSecurityAudit({
      action: "leads.export.failed",
      outcome: "failure",
      requestId,
      actorUserId: auth.actor.userId,
      headers: request.headers,
    });
    return NextResponse.json(
      { message: "Export unavailable." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
