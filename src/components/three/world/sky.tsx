"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { makeGlowTexture, mulberry32 } from "../assets";
import { outdoorAmount } from "../timeline";
import { TIER_SETTINGS, useStory } from "../story-context";

const skyVertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww;
  }
`;

const skyFragment = /* glsl */ `
  uniform float uOutdoor;
  uniform float uTime;
  varying vec3 vDir;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }

  void main() {
    float h = vDir.y;
    // Night sky: deep midnight zenith, blue-violet horizon glow.
    vec3 zenith = vec3(0.012, 0.018, 0.055);
    vec3 horizon = vec3(0.07, 0.10, 0.24);
    vec3 sky = mix(horizon, zenith, smoothstep(-0.05, 0.55, h));
    // faint aurora ribbons
    float band = smoothstep(0.08, 0.28, h) * (1.0 - smoothstep(0.35, 0.62, h));
    float n = noise(vec2(atan(vDir.z, vDir.x) * 3.0 + uTime * 0.02, h * 6.0 - uTime * 0.03));
    float ribbons = pow(max(0.0, sin(atan(vDir.z, vDir.x) * 9.0 + n * 4.0 + uTime * 0.05)), 6.0);
    sky += band * ribbons * vec3(0.03, 0.16, 0.12) * 0.55;
    // below the horizon fades into the ground fog colour
    sky = mix(vec3(0.05, 0.07, 0.16), sky, smoothstep(-0.2, 0.02, h));

    // Stage: a dark cinematic void with a soft warm key glow behind the present.
    vec3 stage = mix(vec3(0.003, 0.005, 0.014), vec3(0.008, 0.012, 0.032), smoothstep(-0.6, 0.5, h));
    float key = pow(max(0.0, dot(vDir, normalize(vec3(0.0, 0.12, -1.0)))), 28.0);
    stage += key * vec3(0.03, 0.022, 0.012);

    gl_FragColor = vec4(mix(stage, sky, uOutdoor), 1.0);
    #include <colorspace_fragment>
  }
`;

const starVertex = /* glsl */ `
  attribute float aSize;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vTwinkle;
  void main() {
    vTwinkle = 0.55 + 0.45 * sin(uTime * (0.8 + aPhase) + aPhase * 30.0);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio;
  }
`;

const starFragment = /* glsl */ `
  uniform float uOpacity;
  varying float vTwinkle;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vec3(1.0, 0.96, 0.88), a * vTwinkle * uOpacity);
  }
`;

/** Sky dome, stars and moon — attached to the camera so they sit at infinity. */
export function Sky() {
  const { tier, progress, reducedMotion } = useStory();
  const group = useRef<THREE.Group>(null);
  const count = TIER_SETTINGS[tier].stars;

  const skyMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        uniforms: { uOutdoor: { value: 1 }, uTime: { value: 0 } },
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );

  const stars = useMemo(() => {
    const rand = mulberry32(11);
    const positions = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const u = rand();
      const v = rand() * 0.92 + 0.08; // mostly above the horizon
      const theta = u * Math.PI * 2;
      const phi = Math.acos(1 - v);
      const r = 420;
      positions.set([Math.sin(phi) * Math.cos(theta) * r, Math.cos(phi) * r, Math.sin(phi) * Math.sin(theta) * r], i * 3);
      sizes[i] = rand() < 0.04 ? 3.2 + rand() * 2 : 0.8 + rand() * 1.6;
      phases[i] = rand();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    const mat = new THREE.ShaderMaterial({
      vertexShader: starVertex,
      fragmentShader: starFragment,
      uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 }, uOpacity: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    return { geo, mat };
  }, [count]);

  const moonGlow = useMemo(() => makeGlowTexture("rgba(235,240,255,1)", "rgba(120,150,255,0)"), []);
  const moonDir = useMemo(() => new THREE.Vector3(-0.42, 0.33, -1).normalize().multiplyScalar(380), []);
  const moonFacing = useMemo(
    () => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), moonDir.clone().negate().normalize()),
    [moonDir],
  );

  const moon = useRef<THREE.Group>(null);

  useFrame((state) => {
    const t = reducedMotion ? 0 : state.clock.elapsedTime;
    const outdoor = outdoorAmount(progress.current ?? 0);
    if (moon.current) moon.current.visible = outdoor > 0.02;
    group.current?.position.copy(state.camera.position);
    skyMaterial.uniforms.uOutdoor.value = outdoor;
    skyMaterial.uniforms.uTime.value = t;
    stars.mat.uniforms.uTime.value = t;
    stars.mat.uniforms.uPixelRatio.value = state.gl.getPixelRatio();
    stars.mat.uniforms.uOpacity.value = 0.25 + outdoor * 0.75;
  });

  return (
    <group ref={group}>
      <mesh material={skyMaterial} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[480, 48, 24]} />
      </mesh>
      <points geometry={stars.geo} material={stars.mat} frustumCulled={false} renderOrder={-9} />
      <group ref={moon} position={moonDir} quaternion={moonFacing}>
        <sprite scale={[110, 110, 1]} renderOrder={-8}>
          <spriteMaterial map={moonGlow} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} fog={false} />
        </sprite>
        <mesh renderOrder={-7}>
          <circleGeometry args={[9, 48]} />
          <meshBasicMaterial color={new THREE.Color(1.6, 1.62, 1.75)} toneMapped={false} fog={false} />
        </mesh>
      </group>
    </group>
  );
}
