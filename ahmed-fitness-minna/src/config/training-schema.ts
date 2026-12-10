import { z } from "zod";

function isValidDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

const dateOnly = z
  .string()
  .trim()
  .refine(isValidDateOnly, "Enter a valid date.");
const optionalDateOnly = z
  .string()
  .trim()
  .refine((value) => !value || isValidDateOnly(value), "Enter a valid date.")
  .default("");

const exerciseSchema = z
  .object({
    name: z.string().trim().min(1, "Add an exercise name.").max(120, "Keep exercise names under 120 characters."),
    sets: z.number().int().min(1, "Use at least one set.").max(20, "Keep sets at 20 or fewer."),
    reps: z.string().trim().min(1, "Add a rep target.").max(40, "Keep the rep target under 40 characters."),
    restSeconds: z.number().int().min(0).max(900, "Keep rest at 15 minutes or less.").default(60),
    notes: z.string().trim().max(300, "Keep exercise notes under 300 characters.").default(""),
  })
  .strict();

export const trainingPlanInputSchema = z
  .object({
    memberUserId: z.string().trim().min(1, "Choose the member this plan is for.").max(100),
    title: z.string().trim().min(2, "Give the plan a clear title.").max(120, "Keep the title under 120 characters."),
    goal: z.string().trim().max(300, "Keep the goal under 300 characters.").default(""),
    daysPerWeek: z.number().int().min(1).max(7).default(3),
    startDate: dateOnly,
    endDate: optionalDateOnly,
    notes: z.string().trim().max(1200, "Keep plan notes under 1,200 characters.").default(""),
    exercises: z
      .array(exerciseSchema)
      .min(1, "Add at least one exercise.")
      .max(30, "A plan can hold up to 30 exercises."),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.endDate && value.endDate < value.startDate) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "The end date must be on or after the start date.",
      });
    }
  });

export type TrainingPlanInput = z.infer<typeof trainingPlanInputSchema>;

export const trainingPlanStatusSchema = z
  .object({
    status: z.enum(["active", "archived"]),
  })
  .strict();

export const trainingAppointmentInputSchema = z
  .object({
    memberUserId: z.string().trim().min(1, "Choose the member this session is for.").max(100),
    title: z.string().trim().min(2, "Give the session a clear title.").max(120, "Keep the title under 120 characters."),
    startsAt: z
      .string()
      .trim()
      .min(1, "Choose the session date and time.")
      .refine((value) => !Number.isNaN(new Date(value).getTime()), "Enter a valid session date and time."),
    durationMinutes: z.number().int().min(15).max(240).default(60),
    location: z.string().trim().max(120, "Keep the location under 120 characters.").default(""),
    notes: z.string().trim().max(600, "Keep session notes under 600 characters.").default(""),
  })
  .strict();

export type TrainingAppointmentInput = z.infer<typeof trainingAppointmentInputSchema>;

export const trainingAppointmentStatusSchema = z
  .object({
    status: z.enum(["scheduled", "completed", "cancelled"]),
  })
  .strict();

const optionalWeight = z
  .number()
  .finite()
  .min(20, "Weight must be at least 20 kg.")
  .max(400, "Weight must be 400 kg or less.")
  .optional();
const optionalBodyFat = z
  .number()
  .finite()
  .min(1, "Body fat must be at least 1%.")
  .max(75, "Body fat must be 75% or less.")
  .optional();
const optionalMeasurement = z
  .number()
  .finite()
  .min(20, "Measurements must be at least 20 cm.")
  .max(300, "Measurements must be 300 cm or less.")
  .optional();

export const trainingProgressInputSchema = z
  .object({
    memberUserId: z.string().trim().min(1, "Choose the member this record is for.").max(100),
    recordedAt: dateOnly,
    weightKg: optionalWeight,
    bodyFatPercent: optionalBodyFat,
    chestCm: optionalMeasurement,
    waistCm: optionalMeasurement,
    hipsCm: optionalMeasurement,
    notes: z.string().trim().max(600, "Keep progress notes under 600 characters.").default(""),
  })
  .strict()
  .superRefine((value, context) => {
    if (
      value.weightKg === undefined &&
      value.bodyFatPercent === undefined &&
      value.chestCm === undefined &&
      value.waistCm === undefined &&
      value.hipsCm === undefined
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["weightKg"],
        message: "Add at least one measurement before saving.",
      });
    }
  });

export type TrainingProgressInput = z.infer<typeof trainingProgressInputSchema>;
