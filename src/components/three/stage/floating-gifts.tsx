"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { makeGlowTexture, makeWrappingTexture, mulberry32 } from "../assets";
import { GOLDEN_GIFT_POSITION, SCENES, TREE_POSITION, clamp, easeInOutCubic, easeOutCubic, local } from "../timeline";
import { useStory } from "../story-context";
import { GiftBox } from "./gift-parts";

const STYLES = [
  { base: "#b3162f", deep: "#5c0916", foil: "#ecc77f", ribbon: "#e6c07a" },
  { base: "#0f4a36", deep: "#062319", foil: "#f0d79a", ribbon: "#c8203d" },
  { base: "#1a2a66", deep: "#0a1233", foil: "#dfe6ff", ribbon: "#e6c07a" },
  { base: "#f4efe6", deep: "#d9cdb8", foil: "#c8203d", ribbon: "#c8203d" },
  { base: "#7d0d20", deep: "#3d0610", foil: "#f6e7c1", ribbon: "#f4efe6" },
];

type GiftPlan = {
  style: number;
  size: number;
  base: THREE.Vector3;
  orbitRadius: number;
  orbitAngle: number;
  orbitHeight: number;
  spin: number;
  delay: number;
};

/**
 * Scene 6 & 7: presents that rest under the tree rise and float around it; the
 * golden gift drifts forward to meet the camera for the final reveal.
 */
export function FloatingGifts() {
  const { tier, progress, reducedMotion } = useStory();
  const count = tier === "low" ? 7 : 11;

  const materials = useMemo(
    () =>
      STYLES.map((s, i) => ({
        paper: new THREE.MeshStandardMaterial({ map: makeWrappingTexture(s.base, s.deep, s.foil, 10 + i), roughness: 0.5 }),
        ribbon: new THREE.MeshStandardMaterial({ color: s.ribbon, metalness: s.ribbon === "#e6c07a" ? 0.9 : 0.2, roughness: 0.36 }),
      })),
    [],
  );
  const golden = useMemo(
    () => ({
      paper: new THREE.MeshPhysicalMaterial({
        map: makeWrappingTexture("#e9c37a", "#9c7432", "#fff4d6", 42),
        metalness: 0.65,
        roughness: 0.25,
        clearcoat: 1,
        emissive: new THREE.Color("#ffb347"),
        emissiveIntensity: 0.05,
      }),
      ribbon: new THREE.MeshPhysicalMaterial({ color: "#b3122e", roughness: 0.3, clearcoat: 1, sheen: 0.5 }),
    }),
    [],
  );
  const glowTex = useMemo(() => makeGlowTexture("rgba(255,232,180,1)", "rgba(255,170,70,0)"), []);

  const plans = useMemo<GiftPlan[]>(() => {
    const rand = mulberry32(31);
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + rand() * 0.3;
      const size = 0.75 + rand() * 0.75;
      const r = 3.2 + rand() * 2.2;
      return {
        style: i % STYLES.length,
        size,
        base: new THREE.Vector3(TREE_POSITION[0] + Math.cos(a) * r, size / 2, TREE_POSITION[2] + Math.sin(a) * r),
        orbitRadius: 7.5 + rand() * 4.5,
        orbitAngle: a + 0.4,
        orbitHeight: 3 + rand() * 10,
        spin: (rand() - 0.5) * 2,
        delay: rand() * 0.25,
      };
    });
  }, [count]);

  const refs = useRef<(THREE.Group | null)[]>([]);
  const goldenRef = useRef<THREE.Group>(null);
  const goldenLid = useRef<THREE.Group>(null);
  const goldenGlow = useRef<THREE.Sprite>(null);
  const goldenLight = useRef<THREE.PointLight>(null);
  const goldenBase = useMemo(() => new THREE.Vector3(TREE_POSITION[0] + 1.8, 0.65, TREE_POSITION[2] + 4.6), []);
  const goldenTarget = useMemo(() => new THREE.Vector3(...GOLDEN_GIFT_POSITION), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    const p = progress.current ?? 0;
    const t = reducedMotion ? 0 : state.clock.elapsedTime;
    const outdoors = p < SCENES.rise[1] || p > SCENES.dive[1];
    const g6 = local(p, SCENES.gifts);
    const g7 = local(p, SCENES.golden);

    plans.forEach((plan, i) => {
      const g = refs.current[i];
      if (!g) return;
      g.visible = outdoors;
      const lift = easeInOutCubic(clamp((g6 - plan.delay) / 0.7));
      const angle = plan.orbitAngle + g6 * 0.9 + g7 * 0.6 + t * 0.05;
      tmp.set(
        TREE_POSITION[0] + Math.cos(angle) * plan.orbitRadius,
        plan.orbitHeight + Math.sin(t * 0.9 + i) * 0.25,
        TREE_POSITION[2] + Math.sin(angle) * plan.orbitRadius,
      );
      g.position.lerpVectors(plan.base, tmp, lift);
      g.rotation.set(lift * plan.spin * 0.6 + Math.sin(t * 0.5 + i) * 0.1 * lift, plan.spin * (g6 + g7) * 2 + i, lift * 0.2);
    });

    if (goldenRef.current) {
      goldenRef.current.visible = outdoors;
      const travel = easeInOutCubic(clamp((g6 - 0.2) / 0.8));
      goldenRef.current.position.lerpVectors(goldenBase, goldenTarget, travel);
      goldenRef.current.position.y += Math.sin(t * 1.2) * 0.06 * travel;
      goldenRef.current.rotation.set(0.05 * travel, (1 - travel) * 1.2 + Math.sin(t * 0.4) * 0.05, 0);
      golden.paper.emissiveIntensity = 0.05 + travel * 0.25 + g7 * 0.9;
      const open = easeOutCubic(clamp((g7 - 0.55) / 0.45));
      if (goldenLid.current) {
        goldenLid.current.position.y = 0.6 + open * 0.55;
        goldenLid.current.rotation.x = -open * 0.5;
      }
      if (goldenGlow.current) {
        const s = 1.5 + travel * 2 + open * 14;
        goldenGlow.current.scale.set(s, s, 1);
        (goldenGlow.current.material as THREE.SpriteMaterial).opacity = travel * 0.5 + open * 0.5;
      }
      if (goldenLight.current) goldenLight.current.intensity = travel * 12 + open * 60;
    }
  });

  return (
    <group>
      {plans.map((plan, i) => (
        <group key={i} ref={(el) => void (refs.current[i] = el)} position={plan.base}>
          <GiftBox size={plan.size} paper={materials[plan.style].paper} ribbon={materials[plan.style].ribbon} />
        </group>
      ))}
      <group ref={goldenRef} position={goldenBase}>
        <mesh material={golden.paper} castShadow>
          <boxGeometry args={[1.2, 1.1, 1.2]} />
        </mesh>
        <mesh material={golden.ribbon} scale={[0.2, 1.11, 1.21]}>
          <boxGeometry />
        </mesh>
        <mesh material={golden.ribbon} scale={[1.21, 1.11, 0.2]}>
          <boxGeometry />
        </mesh>
        <group ref={goldenLid} position-y={0.6}>
          <mesh material={golden.paper} position-y={0.1}>
            <boxGeometry args={[1.3, 0.22, 1.3]} />
          </mesh>
          <mesh material={golden.ribbon} position-y={0.1} scale={[0.21, 0.23, 1.31]}>
            <boxGeometry />
          </mesh>
          <mesh material={golden.ribbon} position-y={0.1} scale={[1.31, 0.23, 0.21]}>
            <boxGeometry />
          </mesh>
        </group>
        <sprite ref={goldenGlow} position-y={0.7} scale={[1.5, 1.5, 1]}>
          <spriteMaterial map={glowTex} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        <pointLight ref={goldenLight} position={[0, 1.2, 0.6]} color="#ffcf8a" intensity={0} distance={14} decay={1.8} />
      </group>
    </group>
  );
}
