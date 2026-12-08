"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { mulberry32 } from "../assets";
import { outdoorAmount } from "../timeline";
import { TIER_SETTINGS, useStory } from "../story-context";

const vertex = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  uniform float uTime;
  uniform vec3 uCamera;
  uniform float uPixelRatio;
  uniform float uSpeed;
  uniform float uOpacity;
  uniform float uRise;
  varying float vAlpha;
  void main() {
    vec3 box = vec3(70.0, 44.0, 70.0);
    vec3 p = position;
    p.y -= uTime * uSpeed * (0.55 + aScale * 0.55) + uRise;
    p.x += sin(uTime * 0.6 + aPhase * 6.28) * 0.7 + uTime * 0.4;
    p.z += cos(uTime * 0.45 + aPhase * 9.0) * 0.6;
    p = mod(p - uCamera + box * 0.5, box) - box * 0.5 + uCamera;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    float depth = -mv.z;
    gl_PointSize = clamp((2.0 + aScale * 4.5) * uPixelRatio * (16.0 / depth), 0.0, 48.0);
    vAlpha = uOpacity * smoothstep(0.4, 2.5, depth) * (1.0 - smoothstep(26.0, 34.0, depth)) * (0.45 + aScale * 0.55);
  }
`;

const fragment = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.05, d);
    gl_FragColor = vec4(0.94, 0.96, 1.0, a * vAlpha);
  }
`;

/** Endless snowfall that wraps around the camera — one draw call, all motion on the GPU. */
export function Snow() {
  const { tier, progress, reducedMotion } = useStory();
  const count = TIER_SETTINGS[tier].snow;

  const { geometry, material } = useMemo(() => {
    const rand = mulberry32(99);
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions.set([rand() * 70, rand() * 44, rand() * 70], i * 3);
      scales[i] = Math.pow(rand(), 2.2);
      phases[i] = rand();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aScale", new THREE.BufferAttribute(scales, 1));
    geometry.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));
    const material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      uniforms: {
        uTime: { value: 0 },
        uCamera: { value: new THREE.Vector3() },
        uPixelRatio: { value: 1 },
        uSpeed: { value: 1.6 },
        uOpacity: { value: 1 },
        uRise: { value: 0 },
      },
      transparent: true,
      depthWrite: false,
    });
    return { geometry, material };
  }, [count]);

  useFrame((state) => {
    const p = progress.current ?? 0;
    const u = material.uniforms;
    u.uTime.value = reducedMotion ? state.clock.elapsedTime * 0.15 : state.clock.elapsedTime;
    u.uCamera.value.copy(state.camera.position);
    u.uPixelRatio.value = state.gl.getPixelRatio();
    // Snow streams past during the rise for a sense of altitude; thins out up in the stage.
    const outdoor = outdoorAmount(p);
    u.uOpacity.value = 0.25 + outdoor * 0.75;
    u.uRise.value = state.camera.position.y * 1.4;
  });

  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
