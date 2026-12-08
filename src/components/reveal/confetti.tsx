"use client";

import { useEffect, useRef } from "react";

const COLORS = ["#e2bd73", "#f5e6bf", "#c8203d", "#f8f5ef", "#4aa07e", "#eed499"];

type Piece = { x: number; y: number; vx: number; vy: number; r: number; vr: number; w: number; h: number; color: string; shape: 0 | 1; life: number };

/** A subtle, self-cleaning confetti burst on a single canvas (skipped for reduced motion). */
export function Confetti({ fire, origin = { x: 0.5, y: 0.45 }, count = 140 }: { fire: number; origin?: { x: number; y: number }; count?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!fire || !canvas.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = canvas.current;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      el.width = el.clientWidth * dpr;
      el.height = el.clientHeight * dpr;
    };
    resize();
    const W = () => el.width;
    const H = () => el.height;
    const pieces: Piece[] = Array.from({ length: count }, () => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.1;
      const speed = (9 + Math.random() * 13) * dpr;
      return {
        x: origin.x * W(),
        y: origin.y * H(),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.35,
        w: (5 + Math.random() * 6) * dpr,
        h: (8 + Math.random() * 8) * dpr,
        color: COLORS[(Math.random() * COLORS.length) | 0],
        shape: Math.random() < 0.3 ? 1 : 0,
        life: 1,
      };
    });
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(2, (now - last) / 16.67);
      last = now;
      ctx.clearRect(0, 0, W(), H());
      let alive = 0;
      for (const p of pieces) {
        if (p.life <= 0) continue;
        p.vx *= 0.985;
        p.vy = p.vy * 0.985 + 0.32 * dpr * dt;
        p.x += p.vx * dt + Math.sin(now / 300 + p.r) * 0.6 * dpr;
        p.y += p.vy * dt;
        p.r += p.vr * dt;
        if (p.y > H() * 0.75) p.life -= 0.012 * dt;
        if (p.y > H() + 40) p.life = 0;
        if (p.life <= 0) continue;
        alive++;
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.color;
        if (p.shape === 1) {
          ctx.beginPath();
          ctx.arc(0, 0, p.w * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.scale(1, Math.cos(now / 160 + p.r)); // paper flutter
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        }
        ctx.restore();
      }
      if (alive > 0) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, W(), H());
    };
    raf = requestAnimationFrame(tick);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [fire, origin.x, origin.y, count]);

  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 z-50 size-full" />;
}
