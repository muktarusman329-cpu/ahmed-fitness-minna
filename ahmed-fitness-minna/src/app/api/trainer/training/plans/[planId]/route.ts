import { NextResponse } from "next/server";
import { trainingPlanStatusSchema } from "@/config/training-schema";
import { requireApiRole } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import {
  trainingErrorResponse,
  trainingInputError,
  trainingMutationResponse,
} from "@/server/training-http";
import { setWorkoutPlanStatusForTrainer } from "@/server/training-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ planId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const authorization = await requireApiRole(request.headers, "Trainer");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "trainer-training-plan-status",
    60,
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
  const parsed = trainingPlanStatusSchema.safeParse(body);
  if (!parsed.success) return trainingInputError(parsed.error);

  const { planId } = await context.params;
  try {
    await setWorkoutPlanStatusForTrainer(
      authorization.actor,
      planId,
      parsed.data.status,
    );
    return trainingMutationResponse(
      parsed.data.status === "archived"
        ? "Workout plan archived."
        : "Workout plan reactivated.",
    );
  } catch (error) {
    return trainingErrorResponse(error, "The workout plan could not be updated.");
  }
}
