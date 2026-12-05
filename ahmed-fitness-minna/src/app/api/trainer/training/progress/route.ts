import { NextResponse } from "next/server";
import { trainingProgressInputSchema } from "@/config/training-schema";
import { requireApiRole } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import {
  readTrainingMemberFilter,
  trainingErrorResponse,
  trainingInputError,
  trainingListResponse,
  trainingMutationResponse,
} from "@/server/training-http";
import {
  createTrainingProgressForTrainer,
  listTrainingProgressForTrainer,
} from "@/server/training-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiRole(request.headers, "Trainer");
  if ("response" in authorization) return authorization.response;

  try {
    const items = await listTrainingProgressForTrainer(
      authorization.actor,
      readTrainingMemberFilter(request),
    );
    return trainingListResponse(items);
  } catch (error) {
    return trainingErrorResponse(error, "Progress records are temporarily unavailable.");
  }
}

export async function POST(request: Request) {
  const authorization = await requireApiRole(request.headers, "Trainer");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "trainer-training-progress-create",
    30,
    15 * 60 * 1000,
    "Progress logging is temporarily unavailable.",
    "Too many progress updates. Try again later.",
  );
  if (guard) return guard;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, message: "Send valid JSON." },
      { status: 400 },
    );
  }
  const parsed = trainingProgressInputSchema.safeParse(body);
  if (!parsed.success) return trainingInputError(parsed.error);

  try {
    await createTrainingProgressForTrainer(authorization.actor, parsed.data);
    return trainingMutationResponse("Progress record saved.");
  } catch (error) {
    return trainingErrorResponse(error, "The progress record could not be saved.");
  }
}
