"use client";

import { useMemo } from "react";
import * as THREE from "three";
import { makeGlowTexture, makeSnowTexture, mulberry32 } from "../assets";
import { CLEARING_RADIUS, TREE_POSITION, pathX, terrainHeight } from "../timeline";
import { useStory } from "../story-context";

/** Snow-covered terrain, distant mountain silhouettes and lanterns along the path. */
export function Ground() {
  const { tier } = useStory();
  const segments = tier === "high" ? 220 : tier === "medium" ? 160 : 110;

  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(520, 520, segments, segments);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, terrainHeight(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    return geo;
  }, [segments]);

  const snowTex = useMemo(() => makeSnowTexture(), []);

  const mountains = useMemo(() => {
    const rand = mulberry32(3);
    const items: { pos: [number, number, number]; scale: [number, number, number]; rot: number }[] = [];
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + rand() * 0.2;
      const r = 205 + rand() * 25;
      const h = 34 + rand() * 46;
      items.push({ pos: [Math.cos(a) * r, -2, Math.sin(a) * r - 40], scale: [38 + rand() * 30, h, 38 + rand() * 30], rot: rand() * Math.PI });
    }
    return items;
  }, []);

  return (
    <group>
      <mesh geometry={geometry} receiveShadow>
        <meshStandardMaterial color="#dfe6f4" roughness={0.92} roughnessMap={snowTex} bumpMap={snowTex} bumpScale={0.15} metalness={0} />
      </mesh>
      {mountains.map((m, i) => (
        <mesh key={i} position={m.pos} scale={m.scale} rotation-y={m.rot}>
          <coneGeometry args={[1, 1, 5, 1]} />
          <meshStandardMaterial color="#1b2550" roughness={1} flatShading />
        </mesh>
      ))}
      <Lanterns />
      <ClearingGlow />
    </group>
  );
}

/** Warm lanterns lining the forest path — they bloom softly as the camera passes. */
function Lanterns() {
  const lanterns = useMemo(() => {
    const items: [number, number, number][] = [];
    let side = 1;
    for (let z = 86; z > -12; z -= 9) {
      const x = pathX(z) + side * 3.1;
      items.push([x, terrainHeight(x, z), z]);
      side *= -1;
    }
    return items;
  }, []);
  const glow = useMemo(() => makeGlowTexture("rgba(255,214,150,1)", "rgba(255,170,90,0)"), []);
  const warm = useMemo(() => new THREE.Color(5, 3.4, 1.6), []);

  return (
    <group>
      {lanterns.map((p, i) => (
        <group key={i} position={p}>
          <mesh position-y={0.8}>
            <cylinderGeometry args={[0.045, 0.06, 1.6, 6]} />
            <meshStandardMaterial color="#1a1410" roughness={0.6} metalness={0.4} />
          </mesh>
          <mesh position-y={1.72}>
            <sphereGeometry args={[0.13, 12, 12]} />
            <meshBasicMaterial color={warm} toneMapped={false} />
          </mesh>
          <sprite position-y={1.72} scale={[1.6, 1.6, 1]}>
            <spriteMaterial map={glow} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
          <mesh rotation-x={-Math.PI / 2} position-y={0.03}>
            <planeGeometry args={[3.4, 3.4]} />
            <meshBasicMaterial map={glow} transparent opacity={0.22} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** A soft pool of warm light on the snow around the giant tree. */
function ClearingGlow() {
  const glow = useMemo(() => makeGlowTexture("rgba(255,205,140,1)", "rgba(255,160,90,0)"), []);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[TREE_POSITION[0], 0.05, TREE_POSITION[2]]}>
      <planeGeometry args={[CLEARING_RADIUS * 1.6, CLEARING_RADIUS * 1.6]} />
      <meshBasicMaterial map={glow} transparent opacity={0.28} depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  );
}
