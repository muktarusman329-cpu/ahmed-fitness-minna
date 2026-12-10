import type { MetadataRoute } from "next";
import { buildManifest } from "@/lib/manifest";
import { getContent } from "@/server/content";

export const dynamic = "force-dynamic";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  return buildManifest(await getContent());
}
