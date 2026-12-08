"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import { Reveal } from "./reveal";

const STEPS = [
  {
    n: "01",
    title: "Create your group",
    body: "Start an exchange and invite your friends, family, or colleagues.",
    art: <GroupArt />,
    tint: "from-evergreen-700/50",
  },
  {
    n: "02",
    title: "Draw names",
    body: "Let the magic happen. Everyone gets assigned a Secret Santa.",
    art: <DrawArt />,
    tint: "from-crimson-800/45",
  },
  {
    n: "03",
    title: "Share the joy",
    body: "Discover your recipient, explore their wishlist, and find the perfect gift.",
    art: <GiftArt />,
    tint: "from-midnight-600/60",
  },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="relative scroll-mt-24 overflow-hidden bg-midnight-950 px-5 py-28 sm:px-10 sm:py-36 lg:px-16">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-px h-48 bg-[linear-gradient(180deg,rgb(3_5_13/0)_0%,var(--color-midnight-950)_100%)] -translate-y-full" />
      <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-24 size-[60rem] -translate-x-1/2 rounded-full bg-gold-400/[0.04] blur-[120px]" />
      <div className="relative mx-auto max-w-[90rem]">
        <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
          <Reveal>
            <p className="eyebrow mb-5">How it works</p>
            <h2 id="how-title" className="max-w-[16ch] font-display text-[clamp(2.4rem,5.4vw,4.75rem)] font-[350] leading-[1] tracking-[-0.03em] text-snow">
              Three small steps to <em className="text-gold-sheen italic">a lot of joy.</em>
            </h2>
          </Reveal>
          <Reveal delay={120} as="p" className="max-w-sm text-base leading-relaxed text-frost">
            No spreadsheets, no paper slips, no accidental peeking. Just a beautifully simple exchange that keeps every secret.
          </Reveal>
        </div>

        <ol className="mt-16 grid gap-6 md:grid-cols-3 lg:mt-24 lg:gap-8">
          {STEPS.map((step, i) => (
            <Reveal as="li" key={step.n} delay={i * 140}>
              <TiltCard>
                <div className={`relative h-[17rem] overflow-hidden rounded-[1.6rem] bg-gradient-to-b ${step.tint} to-transparent [perspective:800px]`}>
                  <div className="absolute inset-0 transition-transform duration-700 ease-[var(--ease-cinematic)] [transform-style:preserve-3d] [transform:rotateX(calc(var(--rx,0deg)*1.6))_rotateY(calc(var(--ry,0deg)*1.6))]">
                    {step.art}
                  </div>
                </div>
                <div className="relative px-2 pb-2 pt-7 [transform:translateZ(30px)]">
                  <div className="flex items-baseline gap-4">
                    <span className="font-display text-5xl font-[300] italic text-gold-300/90">{step.n}</span>
                    <h3 className="font-mono text-xs uppercase tracking-[0.3em] text-snow">{step.title}</h3>
                  </div>
                  <p className="mt-4 max-w-xs text-[0.9375rem] leading-relaxed text-frost">{step.body}</p>
                </div>
              </TiltCard>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Pointer-driven 3D tilt with a moving specular glow. */
function TiltCard({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    ref.current.style.setProperty("--rx", `${(0.5 - y) * 12}deg`);
    ref.current.style.setProperty("--ry", `${(x - 0.5) * 16}deg`);
    ref.current.style.setProperty("--gx", `${x * 100}%`);
    ref.current.style.setProperty("--gy", `${y * 100}%`);
  };
  const onLeave = () => {
    ref.current?.style.setProperty("--rx", "0deg");
    ref.current?.style.setProperty("--ry", "0deg");
  };
  return (
    <div className="group/card [perspective:1200px]">
      <div
        ref={ref}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        className="surface-raised relative rounded-[2rem] p-3 transition-[transform,box-shadow] duration-700 ease-[var(--ease-cinematic)] [transform-style:preserve-3d] [transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] hover:shadow-[0_40px_100px_-40px_rgb(226_189_115/0.35),0_0_0_1px_rgb(226_189_115/0.25)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[2rem] opacity-0 transition-opacity duration-500 group-hover/card:opacity-100 [background:radial-gradient(420px_circle_at_var(--gx,50%)_var(--gy,30%),rgb(255_236_190/0.14),transparent_45%)]"
        />
        {children}
      </div>
    </div>
  );
}

/* ───────────── CSS-3D illustrations (layered in depth, floating) ───────────── */

function Bauble({ x, y, z, size, hue, label, delay }: { x: string; y: string; z: number; size: number; hue: string; label: string; delay: string }) {
  return (
    <div
      className="absolute [transform-style:preserve-3d]"
      style={{ left: x, top: y, transform: `translate(-50%,-50%) translateZ(${z}px)` }}
    >
      <div className="animate-float" style={{ animationDelay: delay }}>
        <div
          className="flex items-center justify-center rounded-full font-display text-sm italic text-white/90 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.7)] transition-transform duration-700 group-hover/card:scale-110"
          style={{
            width: size,
            height: size,
            background: `radial-gradient(circle at 32% 28%, rgb(255 255 255 / 0.85) 0%, ${hue} 22%, color-mix(in oklab, ${hue} 55%, black) 78%)`,
          }}
        >
          {label}
        </div>
      </div>
    </div>
  );
}

function GroupArt() {
  return (
    <div className="absolute inset-0 [transform-style:preserve-3d] [transform:rotateX(14deg)]">
      <svg aria-hidden="true" viewBox="0 0 300 220" className="absolute inset-0 size-full [transform:translateZ(-20px)]" preserveAspectRatio="xMidYMid meet">
        <g fill="none" stroke="url(#thread)" strokeWidth="1" strokeDasharray="2 5">
          <path d="M150 110 L72 70 M150 110 L230 62 M150 110 L60 160 M150 110 L240 160 M150 110 L150 30" />
          <circle cx="150" cy="110" r="78" opacity="0.4" />
        </g>
        <defs>
          <linearGradient id="thread" x1="0" x2="1">
            <stop offset="0" stopColor="#e2bd73" stopOpacity="0.2" />
            <stop offset="0.5" stopColor="#f5e2b4" />
            <stop offset="1" stopColor="#e2bd73" stopOpacity="0.2" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute left-1/2 top-1/2 [transform:translate(-50%,-50%)_translateZ(60px)]">
        <div className="flex size-16 items-center justify-center rounded-2xl bg-[linear-gradient(135deg,#f8e7bd,#e2bd73_50%,#a3803b)] text-3xl font-light text-midnight-950 shadow-[0_0_60px_rgb(226_189_115/0.55)] transition-transform duration-700 group-hover/card:rotate-90">
          +
        </div>
      </div>
      <Bauble x="24%" y="32%" z={20} size={46} hue="#c8203d" label="A" delay="-1s" />
      <Bauble x="77%" y="28%" z={40} size={40} hue="#1f6b4f" label="M" delay="-3s" />
      <Bauble x="20%" y="73%" z={70} size={52} hue="#2b4fa8" label="J" delay="-2s" />
      <Bauble x="80%" y="73%" z={30} size={44} hue="#b8862f" label="L" delay="-4.5s" />
      <Bauble x="50%" y="14%" z={10} size={34} hue="#8a2340" label="S" delay="-5.5s" />
    </div>
  );
}

function DrawArt() {
  const cards = [
    { r: -16, x: -58, z: 0, name: "Maya" },
    { r: 9, x: 54, z: 20, name: "Leo" },
    { r: -3, x: 0, z: 70, name: "?" },
  ];
  return (
    <div className="absolute inset-0 [transform-style:preserve-3d] [transform:rotateX(18deg)]">
      <div className="absolute bottom-6 left-1/2 h-16 w-48 -translate-x-1/2 rounded-[50%] bg-black/40 blur-xl" />
      {cards.map((c, i) => (
        <div
          key={c.name}
          className="absolute left-1/2 top-1/2 [transform-style:preserve-3d]"
          style={{ transform: `translate(-50%,-55%) translateX(${c.x}px) translateZ(${c.z}px) rotate(${c.r}deg)` }}
        >
          <div className="animate-float" style={{ animationDelay: `${-i * 1.7}s` }}>
            <div
              className={`flex h-36 w-28 flex-col items-center justify-center gap-2 rounded-xl border shadow-[0_30px_50px_-20px_rgb(0_0_0/0.8)] transition-transform duration-700 ${
                c.name === "?"
                  ? "border-gold-300/60 bg-[linear-gradient(160deg,#fbf1d8,#e7c882)] group-hover/card:-translate-y-5 group-hover/card:rotate-6"
                  : "border-white/10 bg-[linear-gradient(160deg,#1d2c5e,#0c1533)]"
              }`}
            >
              {c.name === "?" ? (
                <>
                  <span className="font-display text-5xl italic text-crimson-600">?</span>
                  <span className="font-mono text-[0.55rem] uppercase tracking-[0.3em] text-midnight-800">Your person</span>
                </>
              ) : (
                <>
                  <span className="font-display text-xl italic text-frost/40 blur-[3px]">{c.name}</span>
                  <span className="h-px w-10 bg-gold-400/40" />
                </>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function GiftArt() {
  const S = 96;
  const face = "absolute inset-0 border border-black/10";
  const paper =
    "bg-[linear-gradient(90deg,transparent_42%,#f2d48f_42%,#e2bd73_58%,transparent_58%),radial-gradient(circle_at_30%_30%,#d7344f,#8f1328)]";
  return (
    <div className="absolute inset-0 flex items-center justify-center [perspective:700px]">
      <div className="absolute bottom-8 h-10 w-40 rounded-[50%] bg-black/45 blur-xl" />
      <div className="animate-float [transform-style:preserve-3d]">
        <div
          className="relative [transform-style:preserve-3d] transition-transform duration-[1400ms] ease-[var(--ease-cinematic)] [transform:rotateX(-22deg)_rotateY(-35deg)] group-hover/card:[transform:rotateX(-22deg)_rotateY(55deg)]"
          style={{ width: S, height: S }}
        >
          <div className={`${face} ${paper}`} style={{ transform: `translateZ(${S / 2}px)` }} />
          <div className={`${face} ${paper}`} style={{ transform: `rotateY(180deg) translateZ(${S / 2}px)` }} />
          <div className={`${face} ${paper} brightness-75`} style={{ transform: `rotateY(90deg) translateZ(${S / 2}px)` }} />
          <div className={`${face} ${paper} brightness-75`} style={{ transform: `rotateY(-90deg) translateZ(${S / 2}px)` }} />
          <div
            className={`${face} bg-[linear-gradient(90deg,transparent_42%,#f6dc9e_42%,#e2bd73_58%,transparent_58%),linear-gradient(0deg,transparent_42%,#f6dc9e_42%,#e2bd73_58%,transparent_58%),radial-gradient(circle_at_40%_40%,#e0435d,#9b1730)]`}
            style={{ transform: `rotateX(90deg) translateZ(${S / 2}px)` }}
          />
          <div className={`${face} bg-[#5c0d1c]`} style={{ transform: `rotateX(-90deg) translateZ(${S / 2}px)` }} />
          {/* bow */}
          <div className="absolute left-1/2 top-0 [transform-style:preserve-3d]" style={{ transform: `translate(-50%, -50%) translateY(-6px)` }}>
            <div className="flex gap-1">
              <span className="block h-7 w-10 rounded-[60%_40%_40%_60%] border-2 border-gold-200 bg-gold-400/80 [transform:rotate(-20deg)]" />
              <span className="block h-7 w-10 rounded-[40%_60%_60%_40%] border-2 border-gold-200 bg-gold-400/80 [transform:rotate(20deg)]" />
            </div>
          </div>
        </div>
      </div>
      {/* wishlist tag */}
      <div className="absolute right-[12%] top-[18%] [transform:rotate(8deg)_translateZ(60px)]">
        <div className="animate-float [animation-delay:-2s]">
          <div className="w-28 rounded-lg border border-gold-200/40 bg-[#fbf3df] p-3 shadow-[0_20px_40px_-15px_rgb(0_0_0/0.8)] transition-transform duration-700 group-hover/card:-translate-y-2 group-hover/card:rotate-[-4deg]">
            <p className="font-mono text-[0.5rem] uppercase tracking-[0.25em] text-crimson-600">Wishlist</p>
            <div className="mt-2 space-y-1.5">
              <span className="block h-1 w-full rounded bg-midnight-800/25" />
              <span className="block h-1 w-4/5 rounded bg-midnight-800/25" />
              <span className="block h-1 w-3/5 rounded bg-midnight-800/25" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
