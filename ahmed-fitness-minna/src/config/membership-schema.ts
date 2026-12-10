import { z } from "zod";

export const membershipPlanStatuses = ["draft", "published", "archived"] as const;
export const subscriptionStatuses = [
  "pending",
  "active",
  "expired",
  "suspended",
  "cancelled",
  "failed",
] as const;
export const paymentStatuses = ["pending", "succeeded", "failed"] as const;
export const durationUnits = ["day", "week", "month", "year"] as const;

const clockTimeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);

const timeWindowSchema = z
  .object({
    start: clockTimeSchema,
    end: clockTimeSchema,
  })
  .strict()
  .refine((window) => window.start < window.end, "A time window must end after it starts.");

export const accessRestrictionsSchema = z
  .object({
    allowedWeekdays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    timeWindows: z.array(timeWindowSchema).max(16).default([]),
    timezone: z.string().trim().max(80).default(""),
    allowedFacilityIds: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (new Set(value.allowedWeekdays).size !== value.allowedWeekdays.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["allowedWeekdays"],
        message: "Each weekday can only be listed once.",
      });
    }
    if (new Set(value.allowedFacilityIds).size !== value.allowedFacilityIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["allowedFacilityIds"],
        message: "Each facility can only be listed once.",
      });
    }
    if (value.timeWindows.length && !value.timezone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["timezone"],
        message: "Set an IANA timezone when access time windows are configured.",
      });
    } else if (value.timezone) {
      try {
        new Intl.DateTimeFormat("en", { timeZone: value.timezone });
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["timezone"],
          message: "Use a valid IANA timezone.",
        });
      }
    }
  });

export const membershipPlanInputSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(2000),
    priceNaira: z.number().int().min(1).max(Math.floor(Number.MAX_SAFE_INTEGER / 100)),
    duration: z.number().int().min(1).max(100_000),
    durationUnit: z.enum(durationUnits),
    benefits: z.array(z.string().trim().min(1).max(300)).max(50).default([]),
    accessRestrictions: accessRestrictionsSchema.default({
      allowedWeekdays: [],
      timeWindows: [],
      timezone: "",
      allowedFacilityIds: [],
    }),
    displayOrder: z.number().int().min(0).max(1_000_000).default(0),
  })
  .strict();

export const membershipPlanStatusSchema = z
  .object({ status: z.enum(membershipPlanStatuses) })
  .strict();

export const membershipPlanQuerySchema = z.object({
  q: z.string().trim().max(120).default(""),
  status: z.enum(["all", ...membershipPlanStatuses]).default("all"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(25),
});

export const subscriptionQuerySchema = z.object({
  q: z.string().trim().max(120).default(""),
  status: z.enum(["all", ...subscriptionStatuses]).default("all"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(25),
});

export const paymentQuerySchema = z.object({
  q: z.string().trim().max(120).default(""),
  status: z.enum(["all", ...paymentStatuses]).default("all"),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(25),
}).refine((value) => !value.from || !value.to || value.from <= value.to, {
  path: ["to"],
  message: "The end date must be on or after the start date.",
});

export const checkoutRequestSchema = z
  .object({
    planId: z.string().regex(/^[a-f\d]{24}$/i),
    idempotencyKey: z.string().uuid(),
  })
  .strict();

export const paymentReferenceSchema = z
  .object({
    reference: z.string().trim().min(8).max(100).regex(/^[a-zA-Z0-9._=-]+$/),
  })
  .strict();

export type AccessRestrictions = z.infer<typeof accessRestrictionsSchema>;
export type MembershipPlanInput = z.infer<typeof membershipPlanInputSchema>;
