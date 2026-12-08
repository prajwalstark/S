import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Procedural assets. Everything is generated at runtime: zero network requests,
 * no GLB downloads, tiny bundle — and fully art-directable from code.
 */

/* ─────────────────────────────── Random ─────────────────────────────── */

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ─────────────────────────────── Textures ─────────────────────────────── */

function canvas(size: number) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  return [c, c.getContext("2d")!] as const;
}

/** Luxurious wrapping paper: rich base colour with a fine gold-foil star and pinstripe pattern. */
export function makeWrappingTexture(base: string, deep: string, foil = "#e8c37c", seed = 1) {
  const size = 512;
  const [c, ctx] = canvas(size);
  const g = ctx.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, base);
  g.addColorStop(1, deep);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // fibre noise
  const rand = mulberry32(seed);
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = `rgba(255,255,255,${rand() * 0.035})`;
    ctx.fillRect(rand() * size, rand() * size, 1, rand() * 3);
  }

  // diagonal pinstripes
  ctx.strokeStyle = foil;
  ctx.globalAlpha = 0.18;
  ctx.lineWidth = 1.2;
  for (let i = -size; i < size * 2; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.stroke();
  }

  // four-point foil stars on a staggered grid
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = foil;
  const star = (x: number, y: number, r: number) => {
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const rr = k % 2 === 0 ? r : r * 0.28;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  };
  for (let y = 0; y < size + 64; y += 64) {
    for (let x = 0; x < size + 64; x += 64) {
      const ox = (y / 64) % 2 === 0 ? 0 : 32;
      star(x + ox, y, 7);
      ctx.globalAlpha = 0.45;
      star(x + ox + 32, y + 32, 3);
      ctx.globalAlpha = 0.85;
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

/** Soft radial sprite used for glows, the moon halo and light bloom cards. */
export function makeGlowTexture(inner = "rgba(255,244,214,1)", outer = "rgba(255,200,120,0)") {
  const size = 128;
  const [c, ctx] = canvas(size);
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner);
  g.addColorStop(0.25, inner.replace(/[\d.]+\)$/, "0.55)"));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Subtle sparkle/noise map for the snow (used as roughness + bump). */
export function makeSnowTexture() {
  const size = 256;
  const [c, ctx] = canvas(size);
  const img = ctx.createImageData(size, size);
  const rand = mulberry32(42);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 200 + rand() * 55;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(60, 60);
  return tex;
}

/* ─────────────────────────────── Geometry ─────────────────────────────── */

const SNOW = new THREE.Color("#eef3ff");

/**
 * A pine tree as drooping, slightly irregular lathe tiers with snow resting on the
 * upward-facing parts of each tier. Colours are baked into vertex colours so a whole
 * forest renders in a single instanced draw call.
 */
export function makePineGeometry({
  tiers = 4,
  height = 1,
  radius = 0.42,
  segments = 10,
  green = "#173f2e",
  snow = 0.75,
  seed = 7,
}: { tiers?: number; height?: number; radius?: number; segments?: number; green?: string; snow?: number; seed?: number } = {}) {
  const rand = mulberry32(seed);
  const parts: THREE.BufferGeometry[] = [];
  const base = new THREE.Color(green);
  const shade = base.clone().multiplyScalar(0.55);

  const trunk = new THREE.CylinderGeometry(radius * 0.09, radius * 0.13, height * 0.22, 6);
  trunk.translate(0, height * 0.11, 0);
  paint(trunk, new THREE.Color("#3a2418"));
  parts.push(trunk);

  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const tierH = height * (0.42 - t * 0.12);
    const r = radius * (1 - t * 0.72);
    const y0 = height * (0.16 + t * 0.66);
    const profile: THREE.Vector2[] = [];
    const steps = 6;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      profile.push(new THREE.Vector2(Math.max(0.0001, r * u), tierH * Math.pow(1 - u, 1.25)));
    }
    profile.push(new THREE.Vector2(r * 1.03, -tierH * 0.07));
    profile.push(new THREE.Vector2(r * 0.55, -tierH * 0.02));
    const lathe = new THREE.LatheGeometry(profile, segments);
    // organic, uneven silhouette
    const pos = lathe.attributes.position as THREE.BufferAttribute;
    const phase = rand() * 10;
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v);
      const z = pos.getZ(v);
      const a = Math.atan2(z, x);
      const k = 1 + Math.sin(a * 5 + phase) * 0.07 + Math.sin(a * 11 + phase * 2) * 0.04;
      pos.setX(v, x * k);
      pos.setZ(v, z * k);
    }
    lathe.translate(0, y0, 0);
    lathe.computeVertexNormals();
    // snow on upward-facing surfaces near the top of each tier
    const normals = lathe.attributes.normal as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let v = 0; v < pos.count; v++) {
      const ny = normals.getY(v);
      const yLocal = (pos.getY(v) - y0) / tierH;
      const snowy = THREE.MathUtils.smoothstep(ny, 0.18, 0.62) * THREE.MathUtils.smoothstep(yLocal, -0.02, 0.45) * snow;
      const under = THREE.MathUtils.smoothstep(-ny, 0.1, 0.8);
      c.copy(base).lerp(shade, under * 0.8 + rand() * 0.08).lerp(SNOW, Math.min(1, snowy * (0.8 + rand() * 0.4)));
      colors.set([c.r, c.g, c.b], v * 3);
    }
    lathe.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    parts.push(lathe);
  }
  const merged = mergeGeometries(parts.map((p) => p.toNonIndexed()));
  merged.computeBoundingSphere();
  return merged;
}

function paint(geo: THREE.BufferGeometry, color: THREE.Color) {
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([color.r, color.g, color.b], i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

/** Gabled roof prism (unit width/depth), apex at y = 1. */
export function makeRoofGeometry(overhang = 1.12) {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5 * overhang, 0);
  shape.lineTo(0, 1);
  shape.lineTo(0.5 * overhang, 0);
  shape.lineTo(-0.5 * overhang, 0);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: overhang, bevelEnabled: false });
  geo.translate(0, 0, -0.5 * overhang);
  geo.computeVertexNormals();
  return geo;
}

/** A five-point star with a soft bevel — the tree topper. */
export function makeStarGeometry(outer = 1, inner = 0.45, depth = 0.25) {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.6,
    bevelSize: outer * 0.08,
    bevelSegments: 3,
  });
  geo.center();
  return geo;
}
