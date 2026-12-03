import { NextResponse } from "next/server";
import { z } from "zod";
import { hasPermission } from "@/lib/authorization";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import {
  addTrainerAssignment,
  getTrainerAssignments,
} from "@/server/trainer-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ trainerUserId: string }> };
const assignmentSchema = z.object({ memberUserId: z.string().trim().min(1).max(64) }).strict();

async function authorizeAssignmentManagement(request: Request) {
  const authorization = await requireApiPermission(request.headers, "assignments:manage");
  if ("response" in authorization) return authorization;
  if (!hasPermission(authorization.actor, "members:read")) {
    return {
      response: NextResponse.json(
        { ok: false, message: "Member-list access is also required to manage assignments." },
        { status: 403 },
      ),
    };
  }
  return authorization;
}

export async function GET(request: Request, context: RouteContext) {
  const authorization = await authorizeAssignmentManagement(request);
  if ("response" in authorization) return authorization.response;

  const search = new URL(request.url).searchParams.get("q") ?? "";
  if (search.length > 120) {
    return NextResponse.json({ ok: false, message: "Search text is too long." }, { status: 400 });
  }
  const { trainerUserId } = await context.params;
  try {
    const result = await getTrainerAssignments(authorization.actor, trainerUserId, search);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Trainer assignments could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Trainer assignments are temporarily unavailable." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request, context: RouteContext) {
  const authorization = await authorizeAssignmentManagement(request);
  if ("response" in authorization) return authorization.response;
  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "trainer-assignment-create",
    30,
    15 * 60 * 1000,
    "Trainer assignments are temporarily unavailable.",
    "Too many assignment changes. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }
  const parsed = assignmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Choose an active member." }, { status: 400 });
  }

  const { trainerUserId } = await context.params;
  try {
    await addTrainerAssignment(
      authorization.actor,
      trainerUserId,
      parsed.data.memberUserId,
    );
    return NextResponse.json({ ok: true, message: "Trainer assignment saved." }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message.includes("Choose") ? 400 : message.includes("permission") ? 403 : 503;
    console.error(
      "Trainer assignment create failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          status === 400
            ? "Choose an active trainer and active member."
            : status === 403
              ? "You do not have permission."
              : "Trainer assignment could not be saved.",
      },
      { status },
    );
  }
}
