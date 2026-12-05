import { NextResponse } from "next/server";
import { requireApiActor } from "@/server/authz";
import { writeAuditEntry } from "@/server/identity";
import { streamAssetResponse } from "@/server/storage/http";
import { canViewAsset } from "@/server/storage/policy";
import { getFileMetadata } from "@/server/storage/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ assetId: string }> };

const ASSET_ID = /^[A-Za-z0-9_-]{8,128}$/;

export async function GET(request: Request, context: RouteContext) {
  const authorization = await requireApiActor(request.headers);
  if ("response" in authorization) return authorization.response;
  const { actor } = authorization;

  const { assetId } = await context.params;
  if (!ASSET_ID.test(assetId)) {
    return NextResponse.json({ ok: false, message: "Document not found." }, { status: 404 });
  }

  const asset = await getFileMetadata(assetId);
  if (
    !asset ||
    asset.status !== "active" ||
    asset.resourceType !== "raw" ||
    asset.visibility !== "private"
  ) {
    return NextResponse.json({ ok: false, message: "Document not found." }, { status: 404 });
  }
  if (!canViewAsset(actor, asset)) {
    await writeAuditEntry({
      actorUserId: actor.userId,
      action: "storage.asset.download.failed",
      outcome: "blocked",
      changedSections: ["unauthorized"],
    }).catch(() => undefined);
    return NextResponse.json({ ok: false, message: "You do not have permission." }, { status: 403 });
  }

  const response = await streamAssetResponse(asset, "attachment");
  if (response.ok) {
    await writeAuditEntry({
      actorUserId: actor.userId,
      targetUserId: asset.entityType === "member" ? asset.entityId ?? undefined : undefined,
      action: "storage.asset.download.succeeded",
      outcome: "success",
      changedSections: asset.documentCategory ? [asset.documentCategory] : undefined,
    }).catch(() => undefined);
  }
  return response;
}
