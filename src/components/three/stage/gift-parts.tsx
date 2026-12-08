"use client";

import { useMemo } from "react";
import * as THREE from "three";

/** A tied bow: two loops, a knot and two tails. Unit-sized; scale via `size`. */
export function Bow({ material, size = 1 }: { material: THREE.Material; size?: number }) {
  const loop = useMemo(() => new THREE.TorusGeometry(0.22, 0.055, 12, 32), []);
  const knot = useMemo(() => new THREE.SphereGeometry(0.085, 16, 12), []);
  const tail = useMemo(() => {
    const g = new THREE.BoxGeometry(0.11, 0.42, 0.02);
    g.translate(0, -0.21, 0);
    return g;
  }, []);
  return (
    <group scale={size}>
      <mesh geometry={loop} material={material} position={[-0.2, 0.12, 0]} rotation={[0.15, 0.25, 0.55]} scale={[1.05, 0.62, 1]} castShadow />
      <mesh geometry={loop} material={material} position={[0.2, 0.12, 0]} rotation={[0.15, -0.25, -0.55]} scale={[1.05, 0.62, 1]} castShadow />
      <mesh geometry={knot} material={material} position={[0, 0.06, 0]} castShadow />
      <mesh geometry={tail} material={material} position={[-0.04, 0.05, 0.08]} rotation={[-1.25, 0, 0.45]} />
      <mesh geometry={tail} material={material} position={[0.04, 0.05, 0.08]} rotation={[-1.25, 0, -0.45]} />
    </group>
  );
}

/** A simple wrapped gift: box, crossing ribbons and a bow. */
export function GiftBox({
  size = 1,
  paper,
  ribbon,
}: {
  size?: number;
  paper: THREE.Material;
  ribbon: THREE.Material;
}) {
  const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
  return (
    <group scale={size}>
      <mesh geometry={box} material={paper} castShadow receiveShadow />
      <mesh geometry={box} material={ribbon} scale={[0.16, 1.012, 1.012]} />
      <mesh geometry={box} material={ribbon} scale={[1.012, 1.012, 0.16]} />
      <group position-y={0.5}>
        <Bow material={ribbon} size={1.1} />
      </group>
    </group>
  );
}
