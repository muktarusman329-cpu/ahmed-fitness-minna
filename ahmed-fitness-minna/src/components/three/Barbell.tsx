"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { PlatePalette } from "@/config/theme";
import { createContactShadowTexture, createKnurlNormalTexture } from "./textures";

export const plateTones = ["primary", "accent", "lavender"] as const;
export type PlateTone = (typeof plateTones)[number];
export type { PlatePalette };
export type PlateFinish = "polished" | "matte";

type BarbellProps = {
  plateCount: number;
  plateTone: PlateTone;
  colors: PlatePalette;
  maxPlates?: number;
  animatePlates?: boolean;
  active?: boolean;
  finish?: PlateFinish;
  scale?: number;
};

const PLATE_THICKNESS = 0.046;
const PLATE_START = 0.79;
const PLATE_GAP = 0.053;

function plateRadius(index: number): number {
  return Math.max(0.172, 0.24 - index * 0.013);
}

function buildProfile(radius: number): THREE.Vector2[] {
  const half = PLATE_THICKNESS / 2;
  const bevel = 0.012;
  return [
    new THREE.Vector2(0.042, -half + 0.004),
    new THREE.Vector2(0.055, -half),
    new THREE.Vector2(radius - bevel, -half),
    new THREE.Vector2(radius, -half + bevel),
    new THREE.Vector2(radius, half - bevel),
    new THREE.Vector2(radius - bevel, half),
    new THREE.Vector2(0.055, half),
    new THREE.Vector2(0.042, half - 0.004),
  ];
}

function shiftColor(hex: string, amount: number): string {
  const color = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  color.getHSL(hsl);
  color.setHSL(hsl.h, hsl.s, THREE.MathUtils.clamp(hsl.l + amount, 0, 1));
  return `#${color.getHexString()}`;
}

export function Barbell({
  plateCount,
  plateTone,
  colors,
  maxPlates = 6,
  animatePlates = true,
  active = true,
  finish = "polished",
  scale = 1,
}: BarbellProps) {
  const plateGroups = useRef<Array<THREE.Group | null>>([]);
  const { invalidate } = useThree();

  const knurl = useMemo(() => createKnurlNormalTexture(), []);
  const contact = useMemo(() => createContactShadowTexture(), []);
  const normalScale = useMemo(() => new THREE.Vector2(0.65, 0.65), []);
  const profiles = useMemo(
    () => Array.from({ length: maxPlates }, (_, index) => buildProfile(plateRadius(index))),
    [maxPlates],
  );
  const plateColors = useMemo(
    () =>
      Array.from({ length: maxPlates }, (_, index) =>
        shiftColor(colors[plateTone], index % 2 === 0 ? 0 : 0.035),
      ),
    [colors, plateTone, maxPlates],
  );

  useEffect(
    () => () => {
      knurl.dispose();
      contact.dispose();
    },
    [knurl, contact],
  );

  useEffect(() => {
    if (active) invalidate();
  }, [active, invalidate, plateCount, plateTone, colors]);

  useFrame((_, delta) => {
    if (!active) return;
    let animating = false;

    plateGroups.current.forEach((group, index) => {
      if (!group) return;
      const target = index < plateCount ? 1 : 0.0001;
      const next = animatePlates
        ? THREE.MathUtils.damp(group.scale.x, target, 7, delta)
        : target;
      if (Math.abs(next - group.scale.x) > 0.001) animating = true;
      group.scale.setScalar(Math.max(next, 0.0001));
      group.visible = next > 0.015;
    });

    if (animating) invalidate();
  });

  const s = Math.max(0, Math.min(maxPlates, Math.round(plateCount)));
  const materialRoughness = finish === "matte" ? 0.46 : 0.27;

  return (
    <group scale={scale}>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.027, 0.027, 2.2, 32, 1]} />
        <meshStandardMaterial
          color="#C8CEDC"
          metalness={1}
          roughness={0.24}
          normalMap={knurl}
          normalScale={normalScale}
          envMapIntensity={1.15}
        />
      </mesh>

      {[1, -1].map((sign) => (
        <group key={sign}>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[sign * 0.9, 0, 0]}>
            <cylinderGeometry args={[0.052, 0.052, 0.4, 28, 1]} />
            <meshStandardMaterial
              color="#9AA3B6"
              metalness={1}
              roughness={0.36}
              envMapIntensity={1}
            />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[sign * 0.745, 0, 0]}>
            <cylinderGeometry args={[0.085, 0.085, 0.036, 28, 1]} />
            <meshStandardMaterial
              color="#D7DCE8"
              metalness={1}
              roughness={0.22}
              envMapIntensity={1.2}
            />
          </mesh>
          <mesh rotation={[0, 0, Math.PI / 2]} position={[sign * 1.102, 0, 0]}>
            <cylinderGeometry args={[0.058, 0.058, 0.03, 24, 1]} />
            <meshStandardMaterial
              color="#D7DCE8"
              metalness={1}
              roughness={0.28}
              envMapIntensity={1.1}
            />
          </mesh>

          {Array.from({ length: maxPlates }, (_, index) => {
            const visible = index < s;
            return (
              <group
                key={index}
                ref={(node) => {
                  plateGroups.current[index] = node;
                }}
                position={[sign * (PLATE_START + index * PLATE_GAP), 0, 0]}
                scale={visible ? 1 : 0.0001}
                visible={visible}
              >
                <mesh rotation={[0, 0, Math.PI / 2]}>
                  <latheGeometry args={[profiles[index], 64]} />
                  <meshStandardMaterial
                    color={plateColors[index]}
                    metalness={finish === "matte" ? 0.35 : 0.62}
                    roughness={materialRoughness}
                    emissive={plateColors[index]}
                    emissiveIntensity={0.055}
                    envMapIntensity={1.1}
                    side={THREE.DoubleSide}
                  />
                </mesh>
              </group>
            );
          })}
        </group>
      ))}

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.31, 0]}>
        <planeGeometry args={[3.5, 1.9]} />
        <meshBasicMaterial
          map={contact}
          transparent
          opacity={0.55}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}
