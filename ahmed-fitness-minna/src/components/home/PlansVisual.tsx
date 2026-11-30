"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { PlatePalette } from "@/config/theme";
import { SceneBoundary } from "@/components/three/SceneBoundary";
import type { PlateTone } from "@/components/three/Barbell";
import { useScenePreference, useSceneVisibility } from "@/components/three/useScenePreference";

const PlansScene = dynamic(() => import("@/components/three/PlansScene"), { ssr: false });

type PlansVisualProps = {
  plateCount: number;
  plateTone: PlateTone;
  colors: PlatePalette;
  planName: string;
};

export function PlansVisual({ plateCount, plateTone, colors, planName }: PlansVisualProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const visible = useSceneVisibility(panelRef);
  const { status, reason, showCanvas, markReady, fail } = useScenePreference();
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 768px)");
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return (
    <div
      ref={panelRef}
      className="scene-panel scene-panel--plans"
      data-scene-state={status}
      data-scene-reason={reason ?? undefined}
    >
      <div className="plate-fallback" aria-hidden="true">
        <span className="plate-fallback__glow" />
        <span className="plate-fallback__bar" />
        <span className="plate-fallback__plates">
          {Array.from({ length: plateCount }, (_, index) => (
            <span key={index} className="plate-fallback__plate" />
          ))}
        </span>
      </div>

      {showCanvas ? (
        <div className="scene-panel__canvas" aria-hidden="true">
          <SceneBoundary onError={() => fail("error")}>
            <PlansScene
              colors={colors}
              plateCount={plateCount}
              plateTone={plateTone}
              active={visible}
              isMobile={isMobile}
              onReady={markReady}
              onContextLost={() => fail("context-lost")}
            />
          </SceneBoundary>
        </div>
      ) : null}

      <div className="scene-panel__caption">
        <span>Plate load</span>
        <strong>
          {planName}: {plateCount} per side
        </strong>
      </div>
    </div>
  );
}
