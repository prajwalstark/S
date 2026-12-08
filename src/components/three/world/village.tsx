"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { makeGlowTexture, makeRoofGeometry, mulberry32 } from "../assets";
import { TREE_POSITION, terrainHeight } from "../timeline";
import { TIER_SETTINGS, useStory } from "../story-context";

type House = { x: number; z: number; w: number; d: number; h: number; roof: number; rot: number; color: THREE.Color };

const WALLS = ["#7a2a24", "#e9dcc6", "#5b3a2a", "#2f4a63", "#8c6a3f", "#d8c7a8"];

function planVillage(count: number): House[] {
  const rand = mulberry32(21);
  const houses: House[] = [];
  let guard = 0;
  while (houses.length < count && guard++ < 600) {
    // a ring behind and beside the tree, leaving the approach open
    const a = -Math.PI * 0.05 + rand() * Math.PI * 1.1; // mostly behind (towards -z)
    const angle = Math.PI + (a - Math.PI * 0.5) * 1.55;
    const r = 15 + rand() * 13;
    const x = TREE_POSITION[0] + Math.sin(angle) * r;
    const z = TREE_POSITION[2] + Math.cos(angle) * r;
    if (z > TREE_POSITION[2] + 6 && Math.abs(x) < 14) continue;
    if (houses.some((h) => Math.hypot(h.x - x, h.z - z) < 7.2)) continue;
    const w = 3.2 + rand() * 2.2;
    houses.push({
      x,
      z,
      w,
      d: 3 + rand() * 1.8,
      h: 2.2 + rand() * 1.4,
      roof: 1.5 + rand() * 1.1,
      rot: Math.atan2(TREE_POSITION[0] - x, TREE_POSITION[2] - z),
      color: new THREE.Color(WALLS[Math.floor(rand() * WALLS.length)]),
    });
  }
  return houses;
}

/** A small glowing village around the clearing: instanced walls, roofs, snow caps, windows and chimneys. */
export function Village() {
  const { tier } = useStory();
  const houses = useMemo(() => planVillage(TIER_SETTINGS[tier].houses), [tier]);
  const roofGeo = useMemo(() => makeRoofGeometry(1.16), []);
  const snowGeo = useMemo(() => {
    const g = makeRoofGeometry(1.22);
    g.scale(1, 1.04, 1);
    g.translate(0, 0.06, 0);
    return g;
  }, []);

  const walls = useRef<THREE.InstancedMesh>(null);
  const roofs = useRef<THREE.InstancedMesh>(null);
  const snow = useRef<THREE.InstancedMesh>(null);
  const chimneys = useRef<THREE.InstancedMesh>(null);
  const windows = useRef<THREE.InstancedMesh>(null);
  const glows = useRef<THREE.InstancedMesh>(null);

  const windowCount = houses.length * 4;
  const warm = useMemo(() => new THREE.Color(4.2, 2.7, 1.1), []);
  const glowTex = useMemo(() => makeGlowTexture("rgba(255,200,120,1)", "rgba(255,150,70,0)"), []);

  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const local = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const rand = mulberry32(8);
    let wi = 0;
    houses.forEach((h, i) => {
      const y = terrainHeight(h.x, h.z);
      q.setFromAxisAngle(up, h.rot);
      const base = new THREE.Matrix4().compose(new THREE.Vector3(h.x, y, h.z), q, new THREE.Vector3(1, 1, 1));

      local.compose(p.set(0, h.h / 2, 0), new THREE.Quaternion(), s.set(h.w, h.h, h.d));
      walls.current!.setMatrixAt(i, m.multiplyMatrices(base, local));
      walls.current!.setColorAt(i, h.color);

      local.compose(p.set(0, h.h, 0), new THREE.Quaternion().setFromAxisAngle(up, Math.PI / 2), s.set(h.d, h.roof, h.w));
      roofs.current!.setMatrixAt(i, m.multiplyMatrices(base, local));
      snow.current!.setMatrixAt(i, m.multiplyMatrices(base, local));

      local.compose(p.set(h.w * 0.25, h.h + h.roof * 0.75, -h.d * 0.15), new THREE.Quaternion(), s.set(0.45, 1.3, 0.45));
      chimneys.current!.setMatrixAt(i, m.multiplyMatrices(base, local));

      // windows: two on the front (facing the tree), one on each side
      const spots: [number, number, number, number][] = [
        [-h.w * 0.25, h.h * 0.55, h.d / 2 + 0.02, 0],
        [h.w * 0.25, h.h * 0.55, h.d / 2 + 0.02, 0],
        [h.w / 2 + 0.02, h.h * 0.55, 0, Math.PI / 2],
        [-h.w / 2 - 0.02, h.h * 0.55, 0, -Math.PI / 2],
      ];
      for (const [wx, wy, wz, wr] of spots) {
        local.compose(p.set(wx, wy, wz), new THREE.Quaternion().setFromAxisAngle(up, wr), s.set(0.62, 0.78, 1));
        windows.current!.setMatrixAt(wi, m.multiplyMatrices(base, local));
        const lit = rand() < 0.82 ? 0.7 + rand() * 0.5 : 0.06;
        windows.current!.setColorAt(wi, warm.clone().multiplyScalar(lit));
        wi++;
      }
      local.compose(p.set(0, 0.04, h.d / 2 + 1.4), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), s.set(5, 4, 1));
      glows.current!.setMatrixAt(i, m.multiplyMatrices(base, local));
    });
    for (const ref of [walls, roofs, snow, chimneys, windows, glows]) {
      ref.current!.instanceMatrix.needsUpdate = true;
      if (ref.current!.instanceColor) ref.current!.instanceColor.needsUpdate = true;
      ref.current!.computeBoundingSphere();
    }
  }, [houses, warm]);

  return (
    <group>
      <instancedMesh ref={walls} args={[undefined, undefined, houses.length]} castShadow receiveShadow>
        <boxGeometry />
        <meshStandardMaterial roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={roofs} args={[roofGeo, undefined, houses.length]} castShadow>
        <meshStandardMaterial color="#2a2328" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={snow} args={[snowGeo, undefined, houses.length]}>
        <meshStandardMaterial color="#f1f5ff" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={chimneys} args={[undefined, undefined, houses.length]}>
        <boxGeometry />
        <meshStandardMaterial color="#4a3530" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={windows} args={[undefined, undefined, windowCount]}>
        <planeGeometry />
        <meshBasicMaterial toneMapped={false} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={glows} args={[undefined, undefined, houses.length]}>
        <planeGeometry />
        <meshBasicMaterial map={glowTex} transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
      </instancedMesh>
    </group>
  );
}
