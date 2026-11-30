"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { PauseIcon, PlayIcon } from "@/components/ui/Icons";
import type { ImageAsset } from "@/config/schema";
import type { PlatePalette } from "@/config/theme";
import { SceneBoundary } from "@/components/three/SceneBoundary";
import { useScenePreference, useSceneVisibility } from "@/components/three/useScenePreference";

const HeroScene = dynamic(() => import("@/components/three/HeroScene"), { ssr: false });

export function HeroVisual({
  poster,
  model,
  colors,
}: {
  poster: ImageAsset;
  model: string | null;
  colors: PlatePalette;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const visible = useSceneVisibility(panelRef);
  const { status, reason, showCanvas, markReady, fail } = useScenePreference();
  const [paused, setPaused] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 768px)");
    const update = () => setIsMobile(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  return (
    <div className="hero-visual">
      <div
        ref={panelRef}
        className="scene-panel scene-panel--hero"
        data-scene-panel="hero"
        data-scene-state={status}
        data-scene-reason={reason ?? undefined}
        data-scene-model={model ? "custom" : "procedural"}
      >
        <Image
          src={poster.src}
          alt={poster.alt}
          width={poster.width}
          height={poster.height}
          priority
          sizes="(max-width: 900px) 92vw, 560px"
          className="scene-poster"
        />
        <span className="scene-panel__vignette" aria-hidden="true" />

        {showCanvas ? (
          <div className="scene-panel__canvas" aria-hidden="true">
            <SceneBoundary onError={() => fail("error")}>
              <HeroScene
                colors={colors}
                modelSrc={model}
                paused={paused}
                active={visible}
                isMobile={isMobile}
                onReady={markReady}
                onContextLost={() => fail("context-lost")}
              />
            </SceneBoundary>
          </div>
        ) : null}

        <div className="scene-panel__controls">
          {status === "live" ? (
            <button
              type="button"
              className="scene-control"
              onClick={() => setPaused((value) => !value)}
              aria-pressed={paused}
            >
              {paused ? (
                <PlayIcon size={16} aria-hidden="true" />
              ) : (
                <PauseIcon size={16} aria-hidden="true" />
              )}
              <span>{paused ? "Resume animation" : "Pause animation"}</span>
            </button>
          ) : null}
          {status === "live" ? (
            <span className="scene-panel__hint">Move your pointer to tilt the bar</span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
