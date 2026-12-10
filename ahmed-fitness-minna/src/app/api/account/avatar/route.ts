import { NextResponse } from "next/server";
import { requireApiActor } from "@/server/authz";
import { writeAuditEntry } from "@/server/identity";
import { guardSensitiveMutation } from "@/server/mutation-guard";
import { clearAccountAvatar, setAccountAvatar } from "@/server/profile-picture";
import { CloudinaryProviderError } from "@/server/storage/cloudinary";
import { getStorageLimits, StorageConfigurationError } from "@/server/storage/config";
import { readMultipart, StorageRequestError } from "@/server/storage/http";
import { StorageValidationError } from "@/server/storage/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function failureStatus(error: unknown): number {
  if (error instanceof StorageRequestError) return error.status;
  if (error instanceof StorageValidationError) return 400;
  if (error instanceof StorageConfigurationError) return 503;
  if (error instanceof CloudinaryProviderError) return 502;
  return 503;
}

export async function POST(request: Request) {
  const authorization = await requireApiActor(request.headers);
  if ("response" in authorization) return authorization.response;
  const { actor } = authorization;

  const guard = await guardSensitiveMutation(
    request,
    actor.userId,
    "account-avatar-update",
    10,
    15 * 60 * 1000,
    "Profile picture updates are temporarily unavailable.",
    "Too many profile picture updates. Try again later.",
  );
  if (guard) return guard;

  await writeAuditEntry({
    actorUserId: actor.userId,
    targetUserId: actor.userId,
    action: "account.avatar.update.attempted",
    changedSections: ["profile-picture"],
    outcome: "success",
  }).catch(() => undefined);

  try {
    const { file } = await readMultipart(request, getStorageLimits().maxImageBytes);
    const asset = await setAccountAvatar({
      actor,
      buffer: Buffer.from(await file.arrayBuffer()),
      originalFilename: (file.name || "profile-picture.img").slice(0, 200),
    });
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: actor.userId,
      action: "account.avatar.update.succeeded",
      changedSections: ["profile-picture"],
      outcome: "success",
    }).catch(() => undefined);
    return NextResponse.json(
      { ok: true, asset },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: actor.userId,
      action: "account.avatar.update.failed",
      changedSections: ["profile-picture"],
      outcome: "failure",
    }).catch(() => undefined);
    console.error(
      "Profile picture update failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof StorageValidationError || error instanceof StorageRequestError
            ? error.message
            : "The profile picture could not be updated.",
      },
      { status: failureStatus(error) },
    );
  }
}

export async function DELETE(request: Request) {
  const authorization = await requireApiActor(request.headers);
  if ("response" in authorization) return authorization.response;
  const { actor } = authorization;

  const guard = await guardSensitiveMutation(
    request,
    actor.userId,
    "account-avatar-remove",
    10,
    15 * 60 * 1000,
    "Profile picture updates are temporarily unavailable.",
    "Too many profile picture updates. Try again later.",
  );
  if (guard) return guard;

  await writeAuditEntry({
    actorUserId: actor.userId,
    targetUserId: actor.userId,
    action: "account.avatar.remove.attempted",
    changedSections: ["profile-picture"],
    outcome: "success",
  }).catch(() => undefined);

  try {
    await clearAccountAvatar({ actor });
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: actor.userId,
      action: "account.avatar.remove.succeeded",
      changedSections: ["profile-picture"],
      outcome: "success",
    }).catch(() => undefined);
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: actor.userId,
      action: "account.avatar.remove.failed",
      changedSections: ["profile-picture"],
      outcome: "failure",
    }).catch(() => undefined);
    console.error(
      "Profile picture removal failed:",
      error instanceof Error ? error.name : "UnknownError",
    );
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof CloudinaryProviderError || error instanceof StorageConfigurationError
            ? "The profile picture could not be removed. It remains active."
            : "The profile picture could not be removed.",
      },
      { status: failureStatus(error) },
    );
  }
}
