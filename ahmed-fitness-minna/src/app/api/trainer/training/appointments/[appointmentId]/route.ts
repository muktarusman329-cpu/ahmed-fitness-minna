import { NextResponse } from "next/server";
import { trainingAppointmentStatusSchema } from "@/config/training-schema";
import { requireApiRole } from "@/server/authz";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import {
  trainingErrorResponse,
  trainingInputError,
  trainingMutationResponse,
} from "@/server/training-http";
import { setTrainingAppointmentStatusForTrainer } from "@/server/training-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ appointmentId: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const authorization = await requireApiRole(request.headers, "Trainer");
  if ("response" in authorization) return authorization.response;

  const guard = await guardSensitiveMutation(
    request,
    authorization.actor.userId,
    "trainer-training-session-status",
    60,
    15 * 60 * 1000,
    "Session updates are temporarily unavailable.",
    "Too many session updates. Try again later.",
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
  const parsed = trainingAppointmentStatusSchema.safeParse(body);
  if (!parsed.success) return trainingInputError(parsed.error);

  const { appointmentId } = await context.params;
  try {
    await setTrainingAppointmentStatusForTrainer(
      authorization.actor,
      appointmentId,
      parsed.data.status,
    );
    return trainingMutationResponse(
      parsed.data.status === "completed"
        ? "Session marked as completed."
        : "Session cancelled.",
    );
  } catch (error) {
    return trainingErrorResponse(error, "The session could not be updated.");
  }
}
