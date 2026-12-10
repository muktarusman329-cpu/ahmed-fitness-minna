import { NextResponse } from "next/server";
import { z } from "zod";
import { trainerProfileInputSchema } from "@/config/people-schema";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import {
  createTrainerProfile,
  getTrainerDirectory,
} from "@/server/trainer-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z
  .object({
    trainerUserId: z.string().trim().min(1).max(64),
    profile: trainerProfileInputSchema,
  })
  .strict();

function isAdminRole(role: string): boolean {
  return role === "Owner" || role === "Administrator";
}

export async function GET(request: Request) {
  const authorization = await requireApiPermission(request.headers, "trainers:read");
  if ("response" in authorization) return authorization.response;
  if (!isAdminRole(authorization.actor.role)) {
    return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
  }

  const query = new URL(request.url).searchParams.get("q") ?? "";
  if (query.length > 120) {
    return NextResponse.json({ ok: false, message: "Search text is too long." }, { status: 400 });
  }
  try {
    const trainers = await getTrainerDirectory(authorization.actor, query);
    return NextResponse.json({ trainers }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Trainer directory could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Trainer records are temporarily unavailable." },
      { status: 503 },
    );
  }
}

export async function POST(request: Request) {
  const authorization = await requireApiPermission(request.headers, "trainers:write");
  if ("response" in authorization) return authorization.response;
  if (!isAdminRole(authorization.actor.role)) {
    return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
  }
  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "trainer-profile-create",
    20,
    15 * 60 * 1000,
    "Trainer profile updates are temporarily unavailable.",
    "Too many trainer profile changes. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Choose an authenticated trainer and provide valid profile details." },
      { status: 400 },
    );
  }

  try {
    await createTrainerProfile(
      authorization.actor,
      parsed.data.trainerUserId,
      parsed.data.profile,
    );
    return NextResponse.json(
      { ok: true, message: "Trainer profile created." },
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message.includes("already exists") ? 409 : message.includes("Choose") ? 400 : 503;
    console.error(
      "Trainer profile creation failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          status === 409
            ? "A trainer profile already exists."
            : status === 400
              ? "Choose an active trainer staff account."
              : "Trainer profile could not be created.",
      },
      { status },
    );
  }
}
