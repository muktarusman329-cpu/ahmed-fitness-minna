import type { CSSProperties } from "react";
import type { ImageAsset } from "@/config/schema";

/** Renders a stored image at its approved width and aspect ratio without upscaling. */
export function imageFrameStyle(image: Pick<ImageAsset, "width" | "height">): CSSProperties {
  return {
    width: `min(100%, ${image.width}px)`,
    aspectRatio: `${image.width} / ${image.height}`,
  };
}
