"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { Barbell, type PlatePalette, type PlateTone } from "./Barbell";
import { createGlowTexture } from "./textures";

type PlansSceneProps = {
  colors: PlatePalette;
  plateCount: number;
  plateTone: PlateTone;
  active: boolean;
  isMobile: boolean;
  onReady: () => void;
  onContextLost: () => void;
};

function FirstFrame({ onReady }: { onReady: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    onReady();
  });
  return null;
}

function GlowBackdrop({ color }: { color: string }) {
  const texture = useMemo(() => createGlowTexture(color), [color]);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh position={[0, 0.02, -0.9]}>
      <planeGeometry args={[2, 2]} />
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={0.75}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

export default function PlansScene({
  colors,
  plateCount,
  plateTone,
  active,
  isMobile,
  onReady,
  onContextLost,
}: PlansSceneProps) {
  return (
    <Canvas
      dpr={[1, isMobile ? 1.25 : 1.5]}
      camera={{ position: [0.85, 0.58, 3.05], fov: 33, near: 0.1, far: 20 }}
      shadows={false}
      frameloop="demand"
      gl={{
        antialias: !isMobile,
        alpha: true,
        powerPreference: "high-performance",
        stencil: false,
      }}
      style={{ pointerEvents: "none" }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        gl.domElement.addEventListener(
          "webglcontextlost",
          (event) => {
            event.preventDefault();
            onContextLost();
          },
          { once: true },
        );
      }}
    >
      <Suspense fallback={null}>
        <ambientLight intensity={0.42} />
        <directionalLight position={[3.5, 4.5, 3]} intensity={2.2} color="#EDE9FE" />
        <pointLight position={[-3, 1, 1.8]} intensity={16} color={colors.accent} distance={8} />
        <pointLight position={[3, -0.6, 1.5]} intensity={12} color={colors.primary} distance={8} />

        <Environment resolution={128} frames={1}>
          <Lightformer
            form="rect"
            intensity={2.4}
            position={[0, 3, -2]}
            scale={[7, 3, 1]}
            color="#A78BFA"
          />
          <Lightformer
            form="rect"
            intensity={1.6}
            position={[-3.5, 1, 1.5]}
            scale={[2.5, 2.5, 1]}
            color="#22D3EE"
          />
          <Lightformer
            form="rect"
            intensity={2.8}
            position={[3.5, 1.4, 2]}
            scale={[3, 3, 1]}
            color={colors.primary}
          />
        </Environment>

        <group rotation={[0.06, -0.22, 0.03]}>
          <GlowBackdrop color={colors.primary} />
          <Barbell
            plateCount={plateCount}
            plateTone={plateTone}
            colors={colors}
            animatePlates
            active={active}
            scale={1.04}
          />
        </group>
        <FirstFrame onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
