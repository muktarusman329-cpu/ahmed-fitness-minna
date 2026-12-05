import { describe, expect, it } from "vitest";
import {
  trainingAppointmentInputSchema,
  trainingPlanInputSchema,
  trainingProgressInputSchema,
} from "@/config/training-schema";

const exercise = {
  name: "Goblet squat",
  sets: 3,
  reps: "8-10",
  restSeconds: 90,
  notes: "",
};

describe("training schemas", () => {
  it("rejects a plan end date before its start date", () => {
    const result = trainingPlanInputSchema.safeParse({
      memberUserId: "member-1",
      title: "Strength block",
      goal: "",
      daysPerWeek: 3,
      startDate: "2026-12-10",
      endDate: "2026-12-01",
      notes: "",
      exercises: [exercise],
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/end date/i);
    }
  });

  it("requires at least one exercise in a plan", () => {
    const result = trainingPlanInputSchema.safeParse({
      memberUserId: "member-1",
      title: "Strength block",
      goal: "",
      daysPerWeek: 3,
      startDate: "2026-12-10",
      endDate: "",
      notes: "",
      exercises: [],
    });
    expect(result.success).toBe(false);
  });

  it("requires a valid session timestamp", () => {
    const result = trainingAppointmentInputSchema.safeParse({
      memberUserId: "member-1",
      title: "Upper body",
      startsAt: "not-a-date",
      durationMinutes: 60,
      location: "",
      notes: "",
    });
    expect(result.success).toBe(false);
  });

  it("requires at least one progress measurement", () => {
    const result = trainingProgressInputSchema.safeParse({
      memberUserId: "member-1",
      recordedAt: "2026-12-01",
      notes: "Check-in.",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/measurement/i);
    }
  });
});
