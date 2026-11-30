"use client";

import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";

/**
 * Loads the artist-supplied hero GLB. The brief requires metres, the bar centre
 * at the origin and the bar length on X, so the only correction here is a
 * defensive recentre and a scale to the procedural bar's 2.2 m span.
 */
export function HeroModel({ src }: { src: string }) {
  const { scene } = useGLTF(src, "/draco/", true);

  const model = useMemo(() => {
    const clone = scene.clone(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    clone.position.sub(center);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = false;
        child.receiveShadow = false;
      }
    });

    const group = new THREE.Group();
    group.add(clone);
    const longest = Math.max(size.x, size.y, size.z);
    if (longest > 0) group.scale.setScalar(2.2 / longest);
    return group;
  }, [scene]);

  return <primitive object={model} />;
}
