import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { isDemoContentEnabled } from "@/server/demo-content";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ asset: string[] }> },
) {
  // Demo imagery lives in test-fixtures/, outside public/, so it can never be copied into a
  // production build even while the repository is deployed from locally. The URL prefix stays
  // /demo-assets so seed data and test fixtures keep their existing paths.
  if (!isDemoContentEnabled()) {
    return NextResponse.json({ message: "Not found." }, { status: 404 });
  }

  const { asset } = await params;
  const relativePath = asset.map((segment) => decodeURIComponent(segment)).join("/");
  if (
    !relativePath ||
    relativePath.includes("\\") ||
    relativePath.split("/").some((segment) => segment === ".." || segment === "")
  ) {
    return NextResponse.json({ message: "Not found." }, { status: 404 });
  }

  const root = path.join(process.cwd(), "test-fixtures", "demo-assets");
  const filePath = path.resolve(root, relativePath);
  const contentType = CONTENT_TYPES[path.extname(filePath).toLowerCase()];
  if (!contentType || !filePath.startsWith(`${root}${path.sep}`)) {
    return NextResponse.json({ message: "Not found." }, { status: 404 });
  }

  try {
    const file = await readFile(filePath);
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ message: "Not found." }, { status: 404 });
  }
}
