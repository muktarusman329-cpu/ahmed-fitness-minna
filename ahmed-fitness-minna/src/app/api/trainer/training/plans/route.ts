import { NextResponse } from "next/server";
import { trainingPlanInputSchema } from "@/config/training-schema";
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
  createWorkoutPlanForTrainer,
  listTrainingPlansForTrainer,
} from "@/server/training-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiRole(request.headers, "Trainer");
  if ("response" in authorization) return authorization.response;

  try {
    const items = await listTrainingPlansForTrainer(
      authorization.actor,
      readTrainingMemberFilter(request),
    );
    return trainingListResponse(items);
  } catch (error) {
    return trainingErrorResponse(error, "Workout plans are temporarily unavailable.");
  }
}

export async function POST(request: Request) {
  const authorization = await requireApiRole(request.headers, "Trainer");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "trainer-training-plan-create",
    20,
    15 * 60 * 1000,
    "Workout plans are temporarily unavailable.",
    "Too many plan changes. Try again later.",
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
  const parsed = trainingPlanInputSchema.safeParse(body);
  if (!parsed.success) return trainingInputError(parsed.error);

  try {
    await createWorkoutPlanForTrainer(authorization.actor, parsed.data);
    return trainingMutationResponse("Workout plan created.");
  } catch (error) {
    return trainingErrorResponse(error, "The workout plan could not be saved.");
  }
}
