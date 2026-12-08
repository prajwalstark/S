"use client";

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { makeGlowTexture, makePineGeometry, makeStarGeometry, mulberry32 } from "../assets";
import { TREE_HEIGHT, TREE_POSITION, treeLights } from "../timeline";
import { TIER_SETTINGS, useStory } from "../story-context";

const RADIUS = 8.6;
const BULBS = 300;
const ORNAMENTS = 90;
const LIT_COLORS = [new THREE.Color(5.5, 4.2, 2.2), new THREE.Color(5.2, 1.3, 1.0), new THREE.Color(4.8, 4.6, 4.2), new THREE.Color(5.6, 3.4, 1.2)];
const OFF = new THREE.Color(0.06, 0.05, 0.04);

/** Approximate outer radius of the tree silhouette at height fraction f. */
function radiusAt(f: number) {
  return RADIUS * Math.max(0.05, 1 - (f - 0.13) / 0.88);
}

/**
 * The giant decorated tree: drooping snowy tiers, glossy ornaments, a gold tinsel
 * spiral and a garland of lights that switch on one by one as you scroll.
 */
export function GiantTree() {
  const { tier, progress, reducedMotion } = useStory();
  const segments = TIER_SETTINGS[tier].segments;
  const geometry = useMemo(
    () => makePineGeometry({ tiers: 9, height: TREE_HEIGHT, radius: RADIUS, segments, green: "#113828", snow: 0.42, seed: 77 }),
    [segments],
  );

  const bulbs = useRef<THREE.InstancedMesh>(null);
  const ornaments = useRef<THREE.InstancedMesh>(null);
  const star = useRef<THREE.Mesh>(null);
  const starGlow = useRef<THREE.Sprite>(null);
  const starMat = useRef<THREE.MeshStandardMaterial>(null);
  const lastLit = useRef(-1);

  const starGeo = useMemo(() => makeStarGeometry(1.15, 0.48, 0.28), []);
  const glowTex = useMemo(() => makeGlowTexture("rgba(255,236,190,1)", "rgba(255,190,90,0)"), []);

  const bulbPositions = useMemo(() => {
    const out: THREE.Vector3[] = [];
    const turns = 6.5;
    for (let i = 0; i < BULBS; i++) {
      const f = 0.14 + (i / BULBS) * 0.8;
      const a = f * turns * Math.PI * 2;
      const r = radiusAt(f) * 0.9 + 0.12;
      out.push(new THREE.Vector3(Math.cos(a) * r, f * TREE_HEIGHT, Math.sin(a) * r));
    }
    return out;
  }, []);

  const tinsel = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 220; i++) {
      const f = 0.16 + (i / 220) * 0.76;
      const a = f * 5.2 * Math.PI * 2 + Math.PI * 0.6;
      const r = radiusAt(f) * 0.86 + Math.sin(i * 0.7) * 0.08;
      pts.push(new THREE.Vector3(Math.cos(a) * r, f * TREE_HEIGHT - 0.25, Math.sin(a) * r));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 700, 0.07, 5, false);
  }, []);

  useLayoutEffect(() => {
    const rand = mulberry32(5);
    const m = new THREE.Matrix4();
    const palette = ["#b3122e", "#e2bd73", "#c9ced9", "#1f3a8a", "#8a0f22", "#f2d48f"].map((c) => new THREE.Color(c));
    for (let i = 0; i < ORNAMENTS; i++) {
      const f = 0.17 + rand() * 0.72;
      const a = rand() * Math.PI * 2;
      const r = radiusAt(f) * 0.84;
      const s = 0.32 + rand() * 0.22 * (1.2 - f);
      m.compose(new THREE.Vector3(Math.cos(a) * r, f * TREE_HEIGHT - 0.4, Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(s, s, s));
      ornaments.current!.setMatrixAt(i, m);
      ornaments.current!.setColorAt(i, palette[i % palette.length]);
    }
    ornaments.current!.instanceMatrix.needsUpdate = true;
    ornaments.current!.instanceColor!.needsUpdate = true;
    ornaments.current!.computeBoundingSphere();

    bulbPositions.forEach((p, i) => {
      m.makeTranslation(p.x, p.y, p.z);
      bulbs.current!.setMatrixAt(i, m);
      bulbs.current!.setColorAt(i, OFF);
    });
    bulbs.current!.instanceMatrix.needsUpdate = true;
    bulbs.current!.computeBoundingSphere();
  }, [bulbPositions]);

  const tmp = useMemo(() => new THREE.Color(), []);

  useFrame((state) => {
    const p = progress.current ?? 0;
    const amount = treeLights(p);
    const lit = Math.floor(amount * BULBS);
    const t = state.clock.elapsedTime;
    const mesh = bulbs.current;
    if (mesh && (lit !== lastLit.current || !reducedMotion)) {
      for (let i = 0; i < BULBS; i++) {
        if (i < lit) {
          const twinkle = reducedMotion ? 1 : 0.75 + 0.25 * Math.sin(t * (1.3 + (i % 7) * 0.31) + i);
          // the most recently lit bulbs flare briefly
          const flare = 1 + Math.max(0, 1 - (lit - i) / 10) * 0.8;
          tmp.copy(LIT_COLORS[i % LIT_COLORS.length]).multiplyScalar(twinkle * flare);
          mesh.setColorAt(i, tmp);
        } else {
          mesh.setColorAt(i, OFF);
        }
      }
      mesh.instanceColor!.needsUpdate = true;
      lastLit.current = lit;
    }
    const starLit = THREE.MathUtils.smoothstep(amount, 0.88, 1);
    if (starMat.current) starMat.current.emissiveIntensity = 0.15 + starLit * 3.2;
    if (starGlow.current) {
      const s = 2 + starLit * (7 + (reducedMotion ? 0 : Math.sin(t * 2) * 0.6));
      starGlow.current.scale.set(s, s, 1);
      (starGlow.current.material as THREE.SpriteMaterial).opacity = starLit * 0.9;
    }
    if (star.current && !reducedMotion) star.current.rotation.y = t * 0.4;
  });

  return (
    <group position={TREE_POSITION as unknown as THREE.Vector3Tuple}>
      <mesh geometry={geometry} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.78} />
      </mesh>
      <mesh geometry={tinsel}>
        <meshStandardMaterial color="#e2bd73" metalness={1} roughness={0.28} emissive="#5a3d10" emissiveIntensity={0.25} />
      </mesh>
      <instancedMesh ref={ornaments} args={[undefined, undefined, ORNAMENTS]} castShadow>
        <sphereGeometry args={[1, 20, 16]} />
        <meshStandardMaterial metalness={0.85} roughness={0.16} envMapIntensity={1.4} />
      </instancedMesh>
      <instancedMesh ref={bulbs} args={[undefined, undefined, BULBS]}>
        <sphereGeometry args={[0.13, 8, 8]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <group position-y={TREE_HEIGHT + 0.7}>
        <mesh ref={star} geometry={starGeo}>
          <meshStandardMaterial ref={starMat} color="#f2d48f" metalness={0.9} roughness={0.2} emissive="#ffcf70" emissiveIntensity={0.15} toneMapped={false} />
        </mesh>
        <sprite ref={starGlow} scale={[2, 2, 1]}>
          <spriteMaterial map={glowTex} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <pointLight color="#ffcf8a" intensity={40} distance={30} decay={2} />
      </group>
      <pointLight position={[0, 6, 10]} color="#ffb870" intensity={120} distance={36} decay={2} />
    </group>
  );
}
