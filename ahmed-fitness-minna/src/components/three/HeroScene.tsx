"use client";

import { lazy, Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import * as THREE from "three";
import { Barbell, type PlatePalette } from "./Barbell";
import { createGlowTexture } from "./textures";

const HeroModel = lazy(() =>
  import("./HeroModel").then((module) => ({ default: module.HeroModel })),
);

type HeroSceneProps = {
  colors: PlatePalette;
  modelSrc: string | null;
  paused: boolean;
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

function Rig({
  colors,
  modelSrc,
  paused,
}: {
  colors: PlatePalette;
  modelSrc: string | null;
  paused: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const progress = useRef(0);

  useEffect(() => {
    const panel = document.querySelector("[data-scene-panel='hero']");
    const update = () => {
      if (!(panel instanceof HTMLElement)) return;
      const rect = panel.getBoundingClientRect();
      const value = (window.innerHeight - rect.top) / (window.innerHeight + rect.height);
      progress.current = THREE.MathUtils.clamp(value, 0, 1);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  useFrame((state, delta) => {
    const node = group.current;
    if (!node || paused) return;

    const elapsed = state.clock.elapsedTime;
    const targetY = state.pointer.x * 0.3 + Math.sin(elapsed * 0.18) * 0.1;
    const targetX = -state.pointer.y * 0.2;

    node.rotation.y = THREE.MathUtils.damp(node.rotation.y, targetY, 3.5, delta);
    node.rotation.x = THREE.MathUtils.damp(node.rotation.x, targetX, 3.5, delta);
    node.position.y = THREE.MathUtils.damp(
      node.position.y,
      Math.sin(elapsed * 0.55) * 0.022,
      3,
      delta,
    );

    state.camera.position.z = THREE.MathUtils.damp(
      state.camera.position.z,
      3.5 - progress.current * 0.42,
      2.5,
      delta,
    );
    state.camera.position.y = THREE.MathUtils.damp(
      state.camera.position.y,
      0.72 + progress.current * 0.16,
      2.5,
      delta,
    );
    state.camera.lookAt(0, 0, 0);
  });

  return (
    <group ref={group}>
      {modelSrc ? (
        <Suspense
          fallback={
            <Barbell plateCount={4} plateTone="primary" colors={colors} animatePlates={false} />
          }
        >
          <HeroModel src={modelSrc} />
        </Suspense>
      ) : (
        <Barbell plateCount={4} plateTone="primary" colors={colors} animatePlates={false} />
      )}
    </group>
  );
}

function GlowBackdrop({ color }: { color: string }) {
  const texture = useMemo(() => createGlowTexture(color), [color]);
  useEffect(() => () => texture.dispose(), [texture]);

  return (
    <mesh position={[0, 0.02, -0.85]}>
      <planeGeometry args={[2.2, 2.2]} />
      <meshBasicMaterial
        map={texture}
        transparent
        opacity={0.9}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

export default function HeroScene({
  colors,
  modelSrc,
  paused,
  active,
  isMobile,
  onReady,
  onContextLost,
}: HeroSceneProps) {
  return (
    <Canvas
      dpr={[1, isMobile ? 1.25 : 1.5]}
      camera={{ position: [1.16, 0.72, 3.5], fov: 34, near: 0.1, far: 20 }}
      shadows={false}
      frameloop={active && !paused ? "always" : "demand"}
      gl={{
        antialias: !isMobile,
        alpha: true,
        powerPreference: "high-performance",
        stencil: false,
      }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.08;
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
        <ambientLight intensity={0.4} />
        <directionalLight position={[4, 5, 3]} intensity={2.4} color="#EDE9FE" />
        <pointLight position={[-3, 1.2, 2]} intensity={18} color="#22D3EE" distance={9} />
        <pointLight position={[3.2, -0.6, 1.8]} intensity={14} color={colors.primary} distance={9} />

        <Environment resolution={128} frames={1}>
          <Lightformer
            form="rect"
            intensity={2.6}
            position={[0, 3.4, -2]}
            scale={[8, 4, 1]}
            color="#A78BFA"
          />
          <Lightformer
            form="rect"
            intensity={1.8}
            position={[-4, 1.4, 1.6]}
            scale={[3, 3, 1]}
            color="#22D3EE"
          />
          <Lightformer
            form="rect"
            intensity={3}
            position={[4, 1.8, 2.4]}
            scale={[4, 4, 1]}
            color={colors.primary}
          />
          <Lightformer
            form="circle"
            intensity={0.8}
            position={[0, -2.6, 1]}
            scale={3}
            color="#0F172A"
          />
        </Environment>

        <GlowBackdrop color={colors.primary} />
        <Rig colors={colors} modelSrc={modelSrc} paused={paused} />
        <FirstFrame onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
