import { NextResponse } from "next/server";
import { paymentReferenceSchema } from "@/config/membership-schema";
import { requireApiRole } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { verifyMemberPayment } from "@/server/membership-payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const authorization = await requireApiRole(request.headers, "Member");
  if ("response" in authorization) return authorization.response;
  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "member-payment-verify",
    10,
    15 * 60 * 1000,
    "Payment verification is temporarily unavailable.",
    "Too many payment verification requests. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }
  const parsed = paymentReferenceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, message: "Enter a valid payment reference." }, { status: 400 });
  }
  try {
    const result = await verifyMemberPayment(authorization.actor, parsed.data.reference);
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error(
      "Member payment verification failed:",
      error instanceof Error ? error.message : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Payment status could not be verified. Try again shortly." },
      { status: 503 },
    );
  }
}
