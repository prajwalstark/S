"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { mulberry32 } from "../assets";
import { SCENES, local, presence } from "../timeline";
import { TIER_SETTINGS, useStory } from "../story-context";

const vertex = /* glsl */ `
  attribute float aRadius;
  attribute float aAngle;
  attribute float aHeight;
  attribute float aSpeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uSpin;
  uniform float uBurst;
  uniform float uIntensity;
  uniform float uPixelRatio;
  varying float vAlpha;
  void main() {
    float ang = aAngle + uTime * aSpeed * 0.25 + uSpin * aSpeed * 4.0;
    float r = aRadius * (1.0 + uBurst * 2.2);
    float y = aHeight * (1.0 + uBurst) + sin(ang * 2.0 + aAngle * 3.0) * 0.12 + uBurst * 1.6;
    vec3 p = vec3(cos(ang) * r, y, sin(ang) * r);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aSize * uPixelRatio * (6.0 / max(0.5, -mv.z));
    vAlpha = uIntensity * (1.0 - uBurst * 0.55) * (0.6 + 0.4 * sin(uTime * 3.0 + aAngle * 12.0));
  }
`;

const fragment = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float core = smoothstep(0.5, 0.0, d);
    vec3 gold = vec3(2.6, 1.75, 0.75);
    gl_FragColor = vec4(gold * core, core * vAlpha);
  }
`;

/** Golden motes orbiting the present (scene 2) that burst upward as it opens (scene 3). */
export function GoldParticles({ position }: { position: [number, number, number] }) {
  const { tier, progress, reducedMotion } = useStory();
  const count = TIER_SETTINGS[tier].gold;

  const { geometry, material } = useMemo(() => {
    const rand = mulberry32(17);
    const attr = (fn: () => number) => {
      const a = new Float32Array(count);
      for (let i = 0; i < count; i++) a[i] = fn();
      return new THREE.BufferAttribute(a, 1);
    };
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("aRadius", attr(() => 1.2 + Math.pow(rand(), 0.7) * 1.6));
    geometry.setAttribute("aAngle", attr(() => rand() * Math.PI * 2));
    geometry.setAttribute("aHeight", attr(() => (rand() - 0.35) * 1.9));
    geometry.setAttribute("aSpeed", attr(() => (0.5 + rand()) * (rand() < 0.15 ? -1 : 1)));
    geometry.setAttribute("aSize", attr(() => 0.6 + Math.pow(rand(), 3) * 3.2));
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: { uTime: { value: 0 }, uSpin: { value: 0 }, uBurst: { value: 0 }, uIntensity: { value: 0 }, uPixelRatio: { value: 1 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geometry, material };
  }, [count]);

  useFrame((state) => {
    const p = progress.current ?? 0;
    const u = material.uniforms;
    u.uTime.value = reducedMotion ? 0 : state.clock.elapsedTime;
    u.uSpin.value = local(p, SCENES.rotate) + local(p, SCENES.unfold) * 0.6;
    u.uBurst.value = THREE.MathUtils.smoothstep(local(p, SCENES.unfold), 0.25, 1);
    u.uIntensity.value = Math.max(presence(p, [SCENES.rotate[0], SCENES.unfold[1]], 0.12), 0);
    u.uPixelRatio.value = state.gl.getPixelRatio();
  });

  return <points position={position} geometry={geometry} material={material} frustumCulled={false} />;
}
