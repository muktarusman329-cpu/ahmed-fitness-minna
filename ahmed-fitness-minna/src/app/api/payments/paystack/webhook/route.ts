import { NextResponse } from "next/server";
import { isValidPaystackSignature, processPaystackWebhookEvent } from "@/server/membership-payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_WEBHOOK_BYTES = 64 * 1024;

export async function POST(request: Request) {
  const secret = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!secret) {
    return NextResponse.json({ ok: false, message: "Webhook verification is not configured." }, { status: 503 });
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ ok: false, message: "Webhook payload is too large." }, { status: 413 });
  }
  const signature = request.headers.get("x-paystack-signature") ?? "";
  const rawBody = await request.text();
  if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ ok: false, message: "Webhook payload is too large." }, { status: 413 });
  }
  if (!isValidPaystackSignature(rawBody, signature, secret)) {
    return NextResponse.json({ ok: false, message: "Invalid webhook signature." }, { status: 401 });
  }

  let event: unknown;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid webhook payload." }, { status: 400 });
  }
  try {
    await processPaystackWebhookEvent(event);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(
      "Paystack webhook processing failed:",
      error instanceof Error ? error.message : "UnknownError",
    );
    return NextResponse.json({ ok: false, message: "Webhook processing is temporarily unavailable." }, { status: 503 });
  }
}
