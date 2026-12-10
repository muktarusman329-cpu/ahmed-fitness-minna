import { NextResponse } from "next/server";
import { z } from "zod";
import { applyGymSettings, gymSettingsSchema } from "@/config/gym-settings";
import { gymConfigSchema } from "@/config/schema";
import { rawConfig } from "../../../../../gym.config";
import { createTheme } from "@/config/theme";
import { checkSharedRateLimit } from "@/server/shared-rate-limit";
import { getGymSettings, saveGymSettings } from "@/server/gym-settings";
import { hasTrustedMutationOrigin, requireApiPermission } from "@/server/authz";
import { writeAuditEntry } from "@/server/identity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  revision: z.number().int().min(0),
  settings: gymSettingsSchema,
});

export async function GET(request: Request) {
  const authorization = await requireApiPermission(request.headers, "settings:read");
  if ("response" in authorization) return authorization.response;

  try {
    const snapshot = await getGymSettings();
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Gym settings could not be loaded:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Business settings are temporarily unavailable." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: Request) {
  const authorization = await requireApiPermission(request.headers, "settings:write");
  if ("response" in authorization) return authorization.response;
  if (!hasTrustedMutationOrigin(request.headers)) {
    return NextResponse.json({ ok: false, message: "Untrusted request origin." }, { status: 403 });
  }

  let limit: Awaited<ReturnType<typeof checkSharedRateLimit>>;
  try {
    limit = await checkSharedRateLimit(
      "gym-settings-update",
      authorization.actor.userId,
      20,
      15 * 60 * 1000,
    );
  } catch (error) {
    console.error(
      "Gym settings rate-limit store unavailable:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      { ok: false, message: "Business settings are temporarily unavailable." },
      { status: 503 },
    );
  }
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, message: "Too many settings updates. Try again later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, message: "Send valid JSON." }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, message: "Review the settings fields and correct the highlighted values." },
      { status: 400 },
    );
  }

  try {
    const config = applyGymSettings(gymConfigSchema.parse(rawConfig), parsed.data.settings);
    createTheme(config.colors);
  } catch {
    return NextResponse.json(
      { ok: false, message: "The settings are incomplete or fail the site accessibility checks." },
      { status: 400 },
    );
  }

  const changedSections = Object.keys(parsed.data.settings);
  let savedSettings = false;
  try {
    await writeAuditEntry({
      actorUserId: authorization.actor.userId,
      action: "gym.settings.update.attempted",
      changedSections,
    });

    const snapshot = await saveGymSettings(
      parsed.data.settings,
      parsed.data.revision,
      authorization.actor.userId,
    );
    if (!snapshot) {
      await writeAuditEntry({
        actorUserId: authorization.actor.userId,
        action: "gym.settings.update.failed",
        changedSections,
      });
      return NextResponse.json(
        { ok: false, message: "Settings changed in another session. Reload before saving again." },
        { status: 409 },
      );
    }

    savedSettings = true;
    await writeAuditEntry({
      actorUserId: authorization.actor.userId,
      action: "gym.settings.update.succeeded",
      changedSections,
    });
    return NextResponse.json(snapshot, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    console.error(
      "Gym settings update failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    try {
      await writeAuditEntry({
        actorUserId: authorization.actor.userId,
        action: "gym.settings.update.failed",
        changedSections,
      });
    } catch (auditError) {
      console.error(
        "Gym settings failure audit could not be written:",
        auditError instanceof Error ? auditError.name : "UnknownError",
      );
    }
    return NextResponse.json(
      {
        ok: false,
        message: savedSettings
          ? "Settings were saved, but audit confirmation failed. Reload to verify the current version."
          : "Settings could not be saved. No settings change was confirmed.",
      },
      { status: 503 },
    );
  }
}
