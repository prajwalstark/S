"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { makeGlowTexture, makeWrappingTexture } from "../assets";
import { SCENES, STAGE_Y, clamp, easeInCubic, easeInOutCubic, easeOutCubic, easeOutExpo, local, smoothstep } from "../timeline";
import { useStory } from "../story-context";
import { Bow } from "./gift-parts";

const W = 1.6; // box width/depth
const H = 1.45; // box height
const T = 0.035; // paper-board thickness
const BASE: [number, number, number] = [0, STAGE_Y - 0.72, 0];

const coneVertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vNormal = normalize(mat3(modelMatrix) * normal);
    vView = normalize(cameraPosition - world.xyz);
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const coneFragment = /* glsl */ `
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float edge = pow(1.0 - abs(dot(normalize(vNormal), vView)), 1.4);
    float fade = smoothstep(0.0, 0.18, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y));
    float rays = 0.75 + 0.25 * sin(vUv.x * 60.0 + uTime * 0.8) * sin(vUv.x * 23.0 - uTime * 0.5);
    float a = (1.0 - edge) * fade * rays * uOpacity;
    gl_FragColor = vec4(vec3(2.2, 1.6, 0.85) * a, a);
  }
`;

type WallSpec = { key: string; pivot: [number, number, number]; size: [number, number, number]; axis: "x" | "z"; sign: number; inner: number; delay: number };

const WALLS: WallSpec[] = [
  // inner = index of the BoxGeometry face that faces into the box
  { key: "front", pivot: [0, T, W / 2 - T / 2], size: [W, H, T], axis: "x", sign: 1, inner: 5, delay: 0 },
  { key: "right", pivot: [W / 2 - T / 2, T, 0], size: [T, H, W - 2 * T], axis: "z", sign: -1, inner: 1, delay: 0.06 },
  { key: "back", pivot: [0, T, -W / 2 + T / 2], size: [W, H, T], axis: "x", sign: -1, inner: 4, delay: 0.12 },
  { key: "left", pivot: [-W / 2 + T / 2, T, 0], size: [T, H, W - 2 * T], axis: "z", sign: 1, inner: 0, delay: 0.18 },
];

/**
 * Scenes 1–3: the magical present. It floats in a dark void, turns while golden
 * particles orbit, then its lid lifts away and the wrapped walls unfold like petals
 * to reveal a glowing ornament.
 */
export function Present() {
  const { tier, progress, reducedMotion } = useStory();
  const root = useRef<THREE.Group>(null);
  const spinner = useRef<THREE.Group>(null);
  const lid = useRef<THREE.Group>(null);
  const walls = useRef<(THREE.Group | null)[]>([]);
  const ornament = useRef<THREE.Group>(null);
  const glow = useRef<THREE.Sprite>(null);
  const innerLight = useRef<THREE.PointLight>(null);
  const keyLight = useRef<THREE.SpotLight>(null);
  const ornamentMat = useRef<THREE.MeshPhysicalMaterial>(null);

  const physical = tier !== "low";

  const mats = useMemo(() => {
    const paperTex = makeWrappingTexture("#b3162f", "#5c0916", "#ecc77f", 3);
    const paper = physical
      ? new THREE.MeshPhysicalMaterial({ map: paperTex, roughness: 0.48, clearcoat: 0.55, clearcoatRoughness: 0.32, sheen: 0.4, sheenColor: new THREE.Color("#ffd9a0"), sheenRoughness: 0.5 })
      : new THREE.MeshStandardMaterial({ map: paperTex, roughness: 0.5 });
    const ribbon = physical
      ? new THREE.MeshPhysicalMaterial({ color: "#e6c07a", metalness: 0.9, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.2 })
      : new THREE.MeshStandardMaterial({ color: "#e6c07a", metalness: 0.9, roughness: 0.36 });
    const tissue = new THREE.MeshStandardMaterial({ color: "#f3e2bd", roughness: 0.7, emissive: "#3a2508", emissiveIntensity: 0.4, side: THREE.DoubleSide });
    return { paper, ribbon, tissue };
  }, [physical]);

  const wallMaterials = useMemo(
    () => WALLS.map((w) => Array.from({ length: 6 }, (_, i) => (i === w.inner ? mats.tissue : mats.paper))),
    [mats],
  );

  const glowTex = useMemo(() => makeGlowTexture("rgba(255,238,200,1)", "rgba(255,180,80,0)"), []);
  const coneMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: coneVertex,
        fragmentShader: coneFragment,
        uniforms: { uOpacity: { value: 0 }, uTime: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      }),
    [],
  );

  useFrame((state) => {
    const p = progress.current ?? 0;
    const t = reducedMotion ? 0 : state.clock.elapsedTime;
    const visible = p > SCENES.rise[0] - 0.005 && p < SCENES.dive[1] + 0.004;
    if (root.current) root.current.visible = visible;
    if (!visible) return;

    const appear = easeOutExpo(clamp((p - (SCENES.rise[1] - 0.03)) / 0.05));
    const s2 = local(p, SCENES.rotate);
    const s3 = local(p, SCENES.unfold);
    const dive = local(p, SCENES.dive);

    if (spinner.current) {
      const s = 0.55 + appear * 0.45;
      spinner.current.scale.setScalar(Math.max(0.0001, s * (appear > 0 ? 1 : 0)));
      spinner.current.position.y = Math.sin(t * 1.1) * 0.06 * (1 - s3);
      spinner.current.rotation.y = -0.7 + appear * 0.7 + easeInOutCubic(s2) * (Math.PI * 2 + 0.3) - easeOutCubic(s3) * 0.15;
      spinner.current.rotation.x = Math.sin(s2 * Math.PI) * 0.22 + Math.sin(t * 0.7) * 0.02;
      spinner.current.rotation.z = Math.sin(s2 * Math.PI * 2) * 0.08;
    }

    // Lid lifts, tilts, then sails away into the dark.
    if (lid.current) {
      const up = easeOutCubic(clamp(s3 / 0.32));
      const away = easeInCubic(clamp((s3 - 0.22) / 0.45));
      lid.current.position.set(away * -0.6, H + up * 0.9 + away * 2.4, -away * 3.2);
      lid.current.rotation.set(-up * 0.55 - away * 1.4, away * 0.8, up * 0.22);
      lid.current.scale.setScalar(Math.max(0.0001, 1 - smoothstep(0.55, 0.75, s3)));
    }

    // The four walls fall outward like petals.
    WALLS.forEach((w, i) => {
      const g = walls.current[i];
      if (!g) return;
      const a = easeInOutCubic(clamp((s3 - 0.2 - w.delay) / 0.42)) * 1.95 * w.sign;
      if (w.axis === "x") g.rotation.x = a;
      else g.rotation.z = a;
    });

    // The ornament rises, turning slowly, its glow swelling into the light flash.
    const rise = easeOutCubic(clamp((s3 - 0.32) / 0.58));
    if (ornament.current) {
      ornament.current.position.y = 0.72 + rise * (H + 0.25) + Math.sin(t * 1.4) * 0.03 * rise;
      ornament.current.rotation.y = s3 * 2.4 + t * 0.25;
      ornament.current.scale.setScalar(0.6 + rise * 0.4);
    }
    if (ornamentMat.current) ornamentMat.current.emissiveIntensity = 0.05 + rise * 0.9 + dive * 4;
    if (glow.current) {
      const s = 0.4 + rise * 2.8 + easeInCubic(dive) * 30;
      glow.current.scale.set(s, s, 1);
      (glow.current.material as THREE.SpriteMaterial).opacity = rise * 0.85;
    }
    if (innerLight.current) innerLight.current.intensity = rise * 14 + dive * 40;
    if (keyLight.current) keyLight.current.intensity = appear * 55;
    coneMat.uniforms.uOpacity.value = smoothstep(0.35, 0.85, s3) * 0.55 * (1 - dive);
    coneMat.uniforms.uTime.value = t;
  });

  return (
    <group ref={root} position={BASE}>
      <spotLight
        ref={keyLight}
        position={[2.2, 6, 4.5]}
        angle={0.42}
        penumbra={0.85}
        distance={22}
        decay={1.6}
        intensity={0}
        color="#ffe2b5"
      />
      <pointLight position={[-3.2, 1.6, -2.6]} intensity={10} distance={12} color="#6f8cff" />
      <pointLight position={[3, 0.4, 2.4]} intensity={4} distance={9} color="#ff9a7a" />

      <group ref={spinner}>
        {/* bottom board */}
        <mesh position-y={T / 2} material={mats.paper} receiveShadow>
          <boxGeometry args={[W, T, W]} />
        </mesh>
        <mesh position-y={T + 0.002} rotation-x={-Math.PI / 2} material={mats.tissue}>
          <planeGeometry args={[W - 2 * T, W - 2 * T]} />
        </mesh>

        {WALLS.map((w, i) => (
          <group key={w.key} ref={(el) => void (walls.current[i] = el)} position={w.pivot}>
            <mesh position-y={H / 2} material={wallMaterials[i]} castShadow>
              <boxGeometry args={w.size} />
            </mesh>
            {/* vertical ribbon on the outside of each wall */}
            <mesh
              position={[
                w.axis === "z" ? (w.sign === -1 ? T / 2 + 0.006 : -T / 2 - 0.006) : 0,
                H / 2,
                w.axis === "x" ? (w.sign === 1 ? T / 2 + 0.006 : -T / 2 - 0.006) : 0,
              ]}
              material={mats.ribbon}
            >
              <boxGeometry args={w.axis === "x" ? [0.24, H, 0.012] : [0.012, H, 0.24]} />
            </mesh>
          </group>
        ))}

        <group ref={lid} position-y={H}>
          <mesh position-y={0.16} material={mats.paper} castShadow>
            <boxGeometry args={[W + 0.1, 0.32, W + 0.1]} />
          </mesh>
          <mesh position-y={0.16} material={mats.ribbon}>
            <boxGeometry args={[0.25, 0.335, W + 0.115]} />
          </mesh>
          <mesh position-y={0.16} material={mats.ribbon}>
            <boxGeometry args={[W + 0.115, 0.335, 0.25]} />
          </mesh>
          <group position-y={0.33}>
            <Bow material={mats.ribbon} size={1.35} />
          </group>
        </group>

        <group ref={ornament} position-y={0.72}>
          <mesh castShadow>
            <sphereGeometry args={[0.42, 48, 32]} />
            <meshPhysicalMaterial
              ref={ornamentMat}
              color="#e9c47c"
              metalness={1}
              roughness={0.12}
              clearcoat={1}
              clearcoatRoughness={0.05}
              emissive="#ffb54a"
              emissiveIntensity={0.05}
              envMapIntensity={1.6}
            />
          </mesh>
          <mesh rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.425, 0.035, 12, 64]} />
            <meshPhysicalMaterial color="#a5132d" metalness={0.4} roughness={0.25} clearcoat={1} />
          </mesh>
          <mesh position-y={0.45}>
            <cylinderGeometry args={[0.09, 0.11, 0.12, 20]} />
            <meshStandardMaterial color="#c9a053" metalness={1} roughness={0.3} />
          </mesh>
          <mesh position-y={0.55} rotation-y={Math.PI / 2}>
            <torusGeometry args={[0.06, 0.014, 8, 24]} />
            <meshStandardMaterial color="#c9a053" metalness={1} roughness={0.3} />
          </mesh>
          <sprite ref={glow} scale={[0.4, 0.4, 1]}>
            <spriteMaterial map={glowTex} transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} />
          </sprite>
          <pointLight ref={innerLight} intensity={0} distance={8} decay={1.8} color="#ffcf8a" />
        </group>

        {/* volumetric shaft of light rising from the opened box */}
        <mesh position-y={H + 1.6} material={coneMat}>
          <cylinderGeometry args={[1.9, 0.62, 3.6, 48, 1, true]} />
        </mesh>
      </group>
    </group>
  );
}
