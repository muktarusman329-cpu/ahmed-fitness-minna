import { z } from "zod";

export const membershipPassCodeSchema = z
  .string()
  .trim()
  .regex(/^AFM1\.[A-Za-z0-9_-]{43}$/, "Enter a valid membership QR pass.");

export const attendanceScanSchema = z
  .object({
    passCode: membershipPassCodeSchema,
  })
  .strict();

export const attendanceManualCheckInSchema = z
  .object({
    memberNumber: z.string().trim().regex(/^AF-\d{6,}$/, "Enter a valid member number."),
  })
  .strict();

export const membershipPassMutationSchema = z
  .object({
    rotate: z.boolean().default(false),
  })
  .strict();

function isCalendarDate(value: string): boolean {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export const attendanceDirectoryQuerySchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isCalendarDate).optional(),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(25),
  })
  .strict();
