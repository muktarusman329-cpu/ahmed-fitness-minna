import "server-only";
import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import {
  TrainingAccessError,
  TrainingNotFoundError,
  TrainingStateError,
} from "@/server/training-service";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

export function trainingInputError(error: ZodError) {
  return NextResponse.json(
    {
      ok: false,
      message: error.issues[0]?.message ?? "Review the training details and try again.",
    },
    { status: 400, headers: PRIVATE_HEADERS },
  );
}

export function trainingErrorResponse(error: unknown, fallbackMessage: string) {
  if (error instanceof TrainingAccessError) {
    return NextResponse.json(
      { ok: false, message: error.message },
      { status: 403, headers: PRIVATE_HEADERS },
    );
  }
  if (error instanceof TrainingNotFoundError) {
    return NextResponse.json(
      { ok: false, message: error.message },
      { status: 404, headers: PRIVATE_HEADERS },
    );
  }
  if (error instanceof TrainingStateError) {
    return NextResponse.json(
      { ok: false, message: error.message },
      { status: 409, headers: PRIVATE_HEADERS },
    );
  }
  console.error(
    "Training request failed:",
    error instanceof Error ? error.name : "UnknownError",
  );
  return NextResponse.json(
    { ok: false, message: fallbackMessage },
    { status: 503, headers: PRIVATE_HEADERS },
  );
}

export function trainingListResponse<T>(items: T[]) {
  return NextResponse.json({ ok: true, items }, { headers: PRIVATE_HEADERS });
}

export function trainingMutationResponse(message: string) {
  return NextResponse.json({ ok: true, message }, { headers: PRIVATE_HEADERS });
}

export function readTrainingMemberFilter(request: Request): string {
  const value = new URL(request.url).searchParams.get("memberUserId")?.trim() ?? "";
  return /^[A-Za-z0-9_-]{1,100}$/.test(value) ? value : "";
}
