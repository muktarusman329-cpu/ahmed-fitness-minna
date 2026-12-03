import { NextResponse } from "next/server";
import { requireApiRole } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { initializeMemberCheckout } from "@/server/membership-payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const authorization = await requireApiRole(request.headers, "Member");
  if ("response" in authorization) return authorization.response;
  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "member-membership-checkout",
    5,
    15 * 60 * 1000,
    "Checkout is temporarily unavailable.",
    "Too many payment attempts. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }
  try {
    const result = await initializeMemberCheckout(authorization.actor, body);
    return NextResponse.json(result, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("plan") || message.includes("checkout key") || message.includes("key is already")) {
      return NextResponse.json({ ok: false, message }, { status: 400 });
    }
    if (message.includes("pending") || message.includes("prepared")) {
      return NextResponse.json({ ok: false, message }, { status: 409 });
    }
    console.error(
      "Member checkout could not be initialized:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json({ ok: false, message: "Checkout is temporarily unavailable." }, { status: 503 });
  }
}
