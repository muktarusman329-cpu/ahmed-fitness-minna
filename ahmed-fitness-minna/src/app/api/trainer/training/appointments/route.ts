import { NextResponse } from "next/server";
import { trainingAppointmentInputSchema } from "@/config/training-schema";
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
  createTrainingAppointmentForTrainer,
  listTrainingAppointmentsForTrainer,
} from "@/server/training-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiRole(request.headers, "Trainer");
  if ("response" in authorization) return authorization.response;

  try {
    const items = await listTrainingAppointmentsForTrainer(
      authorization.actor,
      readTrainingMemberFilter(request),
    );
    return trainingListResponse(items);
  } catch (error) {
    return trainingErrorResponse(error, "Your schedule is temporarily unavailable.");
  }
}

export async function POST(request: Request) {
  const authorization = await requireApiRole(request.headers, "Trainer");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "trainer-training-session-create",
    30,
    15 * 60 * 1000,
    "Session scheduling is temporarily unavailable.",
    "Too many schedule changes. Try again later.",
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
  const parsed = trainingAppointmentInputSchema.safeParse(body);
  if (!parsed.success) return trainingInputError(parsed.error);

  try {
    await createTrainingAppointmentForTrainer(authorization.actor, parsed.data);
    return trainingMutationResponse("Training session scheduled.");
  } catch (error) {
    return trainingErrorResponse(error, "The training session could not be scheduled.");
  }
}
