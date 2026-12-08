"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { makePineGeometry, mulberry32 } from "../assets";
import { CLEARING_RADIUS, TREE_POSITION, pathX, terrainHeight } from "../timeline";
import { TIER_SETTINGS, useStory } from "../story-context";

type Placement = { x: number; z: number; h: number; rot: number; lean: number };

function placeTrees(count: number, seed: number): Placement[] {
  const rand = mulberry32(seed);
  const items: Placement[] = [];
  let guard = 0;
  while (items.length < count && guard++ < count * 40) {
    // denser near the path so the camera flies between trees
    const nearPath = rand() < 0.45;
    const z = nearPath ? -14 + rand() * 106 : -150 + rand() * 260;
    const x = nearPath ? pathX(z) + (rand() < 0.5 ? -1 : 1) * (4.8 + rand() * 22) : -150 + rand() * 300;
    const dTree = Math.hypot(x - TREE_POSITION[0], z - TREE_POSITION[2]);
    if (dTree < CLEARING_RADIUS + 2 + rand() * 6) continue;
    if (z > -16 && Math.abs(x - pathX(z)) < 4.6) continue;
    // keep the hero vista open in a narrow cone towards the village
    if (z > 40 && Math.abs(x) < 8 + (z - 40) * 0.1) continue;
    const h = 5.5 + rand() * 9 + (Math.abs(x) > 40 ? 3 : 0);
    items.push({ x, z, h, rot: rand() * Math.PI * 2, lean: (rand() - 0.5) * 0.06 });
  }
  return items;
}

function TreeInstances({ count, seed, green, snow }: { count: number; seed: number; green: string; snow: number }) {
  const { tier } = useStory();
  const ref = useRef<THREE.InstancedMesh>(null);
  const geometry = useMemo(() => makePineGeometry({ seed, green, snow, tiers: tier === "low" ? 5 : 6, segments: tier === "low" ? 8 : 11 }), [seed, green, snow, tier]);
  const placements = useMemo(() => placeTrees(count, seed * 97), [count, seed]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    placements.forEach((p, i) => {
      e.set(p.lean, p.rot, p.lean * 0.5);
      q.setFromEuler(e);
      const w = p.h * (0.78 + ((i * 13) % 7) * 0.025);
      m.compose(new THREE.Vector3(p.x, terrainHeight(p.x, p.z) - 0.15, p.z), q, new THREE.Vector3(w, p.h, w));
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [placements]);

  return (
    <instancedMesh ref={ref} args={[geometry, undefined, placements.length]} castShadow={tier === "high"} receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.82} metalness={0} />
    </instancedMesh>
  );
}

/** A snow-dusted pine forest in two tones, each a single instanced draw call. */
export function Forest() {
  const { tier } = useStory();
  const total = TIER_SETTINGS[tier].trees;
  return (
    <group>
      <TreeInstances count={Math.round(total * 0.6)} seed={5} green="#123526" snow={0.92} />
      <TreeInstances count={Math.round(total * 0.4)} seed={9} green="#183f37" snow={0.75} />
    </group>
  );
}
