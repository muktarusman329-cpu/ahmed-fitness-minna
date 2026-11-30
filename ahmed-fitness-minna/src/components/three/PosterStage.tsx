"use client";

import { useState } from "react";
import type { PlatePalette } from "@/config/theme";
import HeroScene from "./HeroScene";

/**
 * Dev-only stage used to render the real WebGL hero off-screen so the poster
 * can be captured from the actual scene instead of a hand-made image.
 */
export function PosterStage({
  colors,
  modelSrc,
}: {
  colors: PlatePalette;
  modelSrc: string | null;
}) {
  const [ready, setReady] = useState(false);

  return (
    <div className="poster-stage" data-poster-ready={ready ? "true" : "false"}>
      <div className="poster-stage__canvas">
        <HeroScene
          colors={colors}
          modelSrc={modelSrc}
          paused
          active={false}
          isMobile={false}
          onReady={() => setReady(true)}
          onContextLost={() => undefined}
        />
      </div>
      <span className="scene-panel__vignette" aria-hidden="true" />
    </div>
  );
}
