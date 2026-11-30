import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { leadsToCsv } from "@/lib/csv";
import { getLeadsCollection } from "@/lib/mongodb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function expectedToken(): string | null {
  const token = process.env.ADMIN_EXPORT_TOKEN?.trim() ?? "";
  return token.length >= 16 ? token : null;
}

function tokensMatch(provided: string, expected: string): boolean {
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  const expected = expectedToken();
  if (!expected) {
    return NextResponse.json({ message: "Not found." }, { status: 404 });
  }

  const authorization = request.headers.get("authorization") ?? "";
  const match = authorization.match(/^Bearer\s+(.+)$/i);
  if (!match || !tokensMatch(match[1], expected)) {
    return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
  }

  try {
    const leads = await getLeadsCollection();
    const rows = await leads.find({}).sort({ createdAt: -1 }).limit(5000).toArray();
    const csv = leadsToCsv(rows);
    const date = new Date().toISOString().slice(0, 10);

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
    return NextResponse.json({ message: "Export unavailable." }, { status: 503 });
  }
}
