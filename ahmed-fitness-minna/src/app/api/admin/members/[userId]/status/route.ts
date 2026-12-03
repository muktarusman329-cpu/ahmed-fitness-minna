import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiPermission } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { setMemberAccountStatus } from "@/server/member-management";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ userId: string }> };
const statusSchema = z.object({ status: z.enum(["active", "suspended"]) }).strict();

export async function PATCH(request: Request, context: RouteContext) {
  const authorization = await requireApiPermission(request.headers, "members:suspend");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "member-account-status",
    20,
    15 * 60 * 1000,
    "Member account updates are temporarily unavailable.",
    "Too many account status changes. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Choose an active or suspended status." },
      { status: 400 },
    );
  }

  const { userId } = await context.params;
  try {
    await setMemberAccountStatus(
      authorization.actor,
      userId,
      parsed.data.status === "suspended",
    );
    return NextResponse.json({ ok: true, status: parsed.data.status }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const status = message.includes("could not be found") ? 404 : message.includes("permission") ? 403 : 400;
    console.error(
      "Member status update failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          status === 404
            ? "Member record not found."
            : status === 403
              ? "You do not have permission."
              : message.includes("own account")
                ? "You cannot suspend your own account."
                : "Member account status could not be changed.",
      },
      { status },
    );
  }
}
