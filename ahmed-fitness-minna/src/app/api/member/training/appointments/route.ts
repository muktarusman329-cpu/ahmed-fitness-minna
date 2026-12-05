import { requireApiRole } from "@/server/authz";
import {
  trainingErrorResponse,
  trainingListResponse,
} from "@/server/training-http";
import { listTrainingAppointmentsForMember } from "@/server/training-service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authorization = await requireApiRole(request.headers, "Member");
  if ("response" in authorization) return authorization.response;

  try {
    const items = await listTrainingAppointmentsForMember(authorization.actor);
    return trainingListResponse(items);
  } catch (error) {
    return trainingErrorResponse(error, "Your training schedule is temporarily unavailable.");
  }
}
