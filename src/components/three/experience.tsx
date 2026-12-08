"use client";

import { Environment, Lightformer, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Bloom, DepthOfField, EffectComposer, Noise, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode, type DepthOfFieldEffect } from "postprocessing";
import { Suspense, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { Ground } from "./world/ground";
import { Forest } from "./world/forest";
import { Village } from "./world/village";
import { GiantTree } from "./world/giant-tree";
import { Sky } from "./world/sky";
import { Snow } from "./world/snow";
import { Present } from "./stage/present";
import { GoldParticles } from "./stage/gold-particles";
import { FloatingGifts } from "./stage/floating-gifts";
import { StoryContext, TIER_SETTINGS, useStory, type QualityTier } from "./story-context";
import {
  GOLDEN_GIFT_POSITION,
  SCENES,
  STAGE_Y,
  TREE_POSITION,
  cameraPose,
  flashAmount,
  local,
  outdoorAmount,
  type CameraPose,
} from "./timeline";

const FOG_OUTDOOR = new THREE.Color().setRGB(0.05, 0.07, 0.17, THREE.LinearSRGBColorSpace);
const FOG_STAGE = new THREE.Color().setRGB(0.006, 0.008, 0.02, THREE.LinearSRGBColorSpace);

/** Drives the camera from the damped scroll progress; also owns fog and the light flash. */
function CameraRig() {
  const { progress, reducedMotion } = useStory();
  const { scene, size } = useThree();
  const pose = useMemo<CameraPose>(() => ({ pos: [0, 0, 0], look: [0, 0, 0] }), []);
  const look = useMemo(() => new THREE.Vector3(), []);
  const flash = useRef<THREE.Mesh>(null);
  const forward = useMemo(() => new THREE.Vector3(), []);
  const fog = useMemo(() => new THREE.FogExp2(FOG_OUTDOOR.clone(), 0.011), []);
  scene.fog = fog;

  useFrame((state) => {
    const p = progress.current ?? 0;
    const cam = state.camera as THREE.PerspectiveCamera;
    cameraPose(p, pose);
    const t = state.clock.elapsedTime;
    const drift = reducedMotion ? 0 : 1;
    cam.position.set(pose.pos[0] + Math.sin(t * 0.31) * 0.05 * drift, pose.pos[1] + Math.sin(t * 0.43) * 0.035 * drift, pose.pos[2]);
    cam.lookAt(look.set(pose.look[0], pose.look[1], pose.look[2]));

    const aspect = size.width / size.height;
    const fov = aspect < 0.75 ? 60 : aspect < 1.15 ? 50 : 40;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }

    const outdoor = outdoorAmount(p);
    fog.color.lerpColors(FOG_STAGE, FOG_OUTDOOR, outdoor);
    fog.density = THREE.MathUtils.lerp(0.034, 0.0105, outdoor);
    // Studio reflections belong to the present; outdoors the night sky does the lighting.
    scene.environmentIntensity = THREE.MathUtils.lerp(1, 0.4, outdoor);

    // Full-screen flash hides the stage → forest cut and crowns the finale.
    const finale = THREE.MathUtils.smoothstep(local(p, SCENES.golden), 0.82, 1);
    const f = Math.max(flashAmount(p), finale);
    if (flash.current) {
      flash.current.visible = f > 0.001;
      cam.getWorldDirection(forward);
      flash.current.position.copy(cam.position).addScaledVector(forward, 0.5);
      flash.current.quaternion.copy(cam.quaternion);
      (flash.current.material as THREE.MeshBasicMaterial).opacity = f;
    }
  }, -1);

  return (
    <mesh ref={flash} renderOrder={1000} frustumCulled={false}>
      <planeGeometry args={[4, 4]} />
      <meshBasicMaterial color={new THREE.Color(1.6, 1.35, 0.95)} transparent opacity={0} depthTest={false} depthWrite={false} toneMapped={false} fog={false} />
    </mesh>
  );
}

function Lights() {
  const { tier } = useStory();
  const shadows = TIER_SETTINGS[tier].shadows;
  return (
    <>
      <hemisphereLight args={["#5a6fb0", "#0b1022", 0.7]} />
      <directionalLight
        position={[TREE_POSITION[0] - 38, 46, TREE_POSITION[2] - 48]}
        intensity={1.5}
        color="#b8c6ff"
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-camera-far={160}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      >
        <object3D attach="target" position={[...TREE_POSITION]} />
      </directionalLight>
      <directionalLight position={[20, 30, 60]} intensity={0.35} color="#ffd6a3" />
    </>
  );
}

/** Keeps depth-of-field focused on the subject of the current scene. */
function FocusTracker({ dof }: { dof: RefObject<DepthOfFieldEffect | null> }) {
  const { progress } = useStory();
  const stage = useMemo(() => new THREE.Vector3(0, STAGE_Y + 0.4, 0), []);
  const tree = useMemo(() => new THREE.Vector3(TREE_POSITION[0], 9, TREE_POSITION[2]), []);
  const gift = useMemo(() => new THREE.Vector3(...GOLDEN_GIFT_POSITION), []);
  useFrame((state) => {
    const effect = dof.current;
    if (!effect) return;
    const p = progress.current ?? 0;
    const target = p < SCENES.dive[1] && p > SCENES.rise[0] + 0.03 ? stage : p > SCENES.gifts[0] + 0.05 ? gift : tree;
    if (p < SCENES.rise[0] || (p > SCENES.dive[1] && p < SCENES.tree[0])) {
      effect.target = null;
      effect.cocMaterial.worldFocusDistance = 30;
    } else {
      effect.target = target;
    }
    effect.cocMaterial.worldFocusRange = p > SCENES.dive[1] ? 18 : 3.5;
    void state;
  });
  return null;
}

function Effects() {
  const { tier } = useStory();
  const dof = useRef<DepthOfFieldEffect>(null);
  const settings = TIER_SETTINGS[tier];
  return (
    <>
      {settings.dof && <FocusTracker dof={dof} />}
      {settings.dof ? (
        <EffectComposer multisampling={4} enableNormalPass={false}>
          <Bloom mipmapBlur intensity={1.05} luminanceThreshold={0.82} luminanceSmoothing={0.25} radius={0.78} />
          <DepthOfField ref={dof} worldFocusDistance={12} worldFocusRange={4} bokehScale={2.6} />
          <ToneMapping mode={ToneMappingMode.AGX} />
          <Vignette eskil={false} offset={0.22} darkness={0.72} />
          <Noise premultiply opacity={0.32} />
        </EffectComposer>
      ) : (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <Bloom mipmapBlur intensity={tier === "low" ? 0.75 : 1.0} luminanceThreshold={0.82} luminanceSmoothing={0.25} radius={0.72} />
          <ToneMapping mode={ToneMappingMode.AGX} />
          <Vignette eskil={false} offset={0.22} darkness={0.72} />
          <Noise premultiply opacity={0.28} />
        </EffectComposer>
      )}
    </>
  );
}

function World() {
  return (
    <>
      <Lights />
      <Sky />
      <Ground />
      <Forest />
      <Village />
      <GiantTree />
      <FloatingGifts />
      <Present />
      <GoldParticles position={[0, STAGE_Y, 0]} />
      <Snow />
      <Environment resolution={128} frames={1} background={false}>
        <Lightformer form="rect" intensity={3} color="#ffd9a0" position={[0, 6, 4]} scale={[10, 3, 1]} />
        <Lightformer form="rect" intensity={1.4} color="#fff1d6" position={[0, 1.5, 9]} scale={[12, 5, 1]} />
        <Lightformer form="rect" intensity={1.6} color="#7f9cff" position={[-6, 2, -4]} rotation-y={Math.PI / 2} scale={[8, 4, 1]} />
        <Lightformer form="ring" intensity={2.4} color="#ffe6bd" position={[5, 3, -2]} scale={3} />
        <Lightformer form="rect" intensity={0.55} color="#8fa3d9" position={[0, -4, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#c8203d" position={[7, 1, 2]} rotation-y={-Math.PI / 2} scale={[3, 6, 1]} />
      </Environment>
    </>
  );
}

export type ExperienceProps = {
  progress: RefObject<number>;
  tier: QualityTier;
  reducedMotion: boolean;
  active: boolean;
  onReady?: () => void;
  onTierChange?: (tier: QualityTier) => void;
};

/** The single, persistent WebGL canvas behind the hero and the scroll story. */
export default function Experience({ progress, tier, reducedMotion, active, onReady, onTierChange }: ExperienceProps) {
  const [dpr, setDpr] = useState(TIER_SETTINGS[tier].dpr[1]);
  const story = useMemo(() => ({ progress, tier, reducedMotion }), [progress, tier, reducedMotion]);

  return (
    <Canvas
      dpr={dpr}
      shadows={TIER_SETTINGS[tier].shadows ? "soft" : false}
      frameloop={active ? "always" : "never"}
      gl={{ antialias: false, powerPreference: "high-performance", stencil: false, alpha: false }}
      camera={{ fov: 40, near: 0.1, far: 1200, position: [0, 5.2, 64] }}
      onCreated={({ gl }) => {
        gl.setClearColor("#060a18");
        // first rendered frame → reveal the canvas
        requestAnimationFrame(() => requestAnimationFrame(() => onReady?.()));
      }}
      aria-hidden="true"
    >
      <StoryContext.Provider value={story}>
        <PerformanceMonitor
          bounds={() => [45, 58]}
          flipflops={3}
          onDecline={() => {
            setDpr((d) => Math.max(0.75, d - 0.25));
            if (tier === "high") onTierChange?.("medium");
            else if (tier === "medium") onTierChange?.("low");
          }}
          onIncline={() => setDpr((d) => Math.min(TIER_SETTINGS[tier].dpr[1], d + 0.15))}
        />
        <CameraRig />
        <Suspense fallback={null}>
          <World />
          <Effects />
        </Suspense>
      </StoryContext.Provider>
    </Canvas>
  );
}
