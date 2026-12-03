import { z } from "zod";
import { AUTH_PERMISSIONS } from "@/lib/auth-permissions";
import type { AuthRole } from "@/server/identity";

function isValidBirthDate(value: string): boolean {
  if (!value) return true;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value &&
    value <= new Date().toISOString().slice(0, 10)
  );
}

function isLocalAssetPath(value: string): boolean {
  if (!value) return true;
  try {
    const decoded = decodeURIComponent(value);
    return (
      decoded.startsWith("/") &&
      !decoded.startsWith("//") &&
      !decoded.includes("\\") &&
      !decoded.includes("?") &&
      !decoded.includes("#") &&
      !decoded.split("/").includes("..")
    );
  } catch {
    return false;
  }
}

const optionalContactText = z.string().trim().max(120);
const phoneValue = z
  .string()
  .trim()
  .max(32)
  .refine((value) => !value || /^[+\d][\d\s().-]*$/.test(value), "Enter a valid phone number.");
const phone = phoneValue.default("");
const emergencyContactSchema = z
  .object({
    name: optionalContactText,
    relationship: optionalContactText,
    phone: phoneValue,
  })
  .strict();
const profilePhotoPath = z
  .string()
  .trim()
  .max(300)
  .refine(isLocalAssetPath, "Use a local public image path.");

export const memberProfileInputSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100),
    phone,
    dateOfBirth: z.string().trim().refine(isValidBirthDate, "Enter a valid past date."),
    address: z.string().trim().max(500).default(""),
    emergencyContact: emergencyContactSchema
      .default({ name: "", relationship: "", phone: "" }),
    profilePhotoPath: profilePhotoPath.default(""),
  })
  .strict();

export type MemberProfileInput = z.infer<typeof memberProfileInputSchema>;

export const memberProfilePatchSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    phone: phoneValue.optional(),
    dateOfBirth: z.string().trim().refine(isValidBirthDate, "Enter a valid past date.").optional(),
    address: z.string().trim().max(500).optional(),
    emergencyContact: emergencyContactSchema.optional(),
    profilePhotoPath: profilePhotoPath.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Change at least one profile field.");

export type MemberProfilePatch = z.infer<typeof memberProfilePatchSchema>;

const availabilitySlotSchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    start: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    end: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  })
  .strict()
  .refine((slot) => slot.start < slot.end, "Availability must end after it starts.");

export const trainerProfileInputSchema = z
  .object({
    title: z.string().trim().max(120).default(""),
    bio: z.string().trim().max(1200).default(""),
    phone,
    qualifications: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
    specialties: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
    availability: z.array(availabilitySlotSchema).max(28).default([]),
    profilePhotoPath: z
      .string()
      .trim()
      .max(300)
      .refine(isLocalAssetPath, "Use a local public image path.")
      .default(""),
    active: z.boolean().default(true),
  })
  .strict();

export type TrainerProfileInput = z.infer<typeof trainerProfileInputSchema>;

export const memberDirectoryQuerySchema = z.object({
  q: z.string().trim().max(120).default(""),
  status: z.enum(["all", "active", "suspended", "unverified"]).default("all"),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(25),
});

export const staffPermissionsSchema = z
  .object({
    permissions: z.array(z.enum(AUTH_PERMISSIONS)).max(AUTH_PERMISSIONS.length),
  })
  .strict();

export type ManagedStaffRole = Exclude<AuthRole, "Member" | "Owner">;
