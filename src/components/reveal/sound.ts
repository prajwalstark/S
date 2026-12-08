"use client";

/** Tiny WebAudio "sleigh bell" chime — synthesized, no audio files to download. */
let ctx: AudioContext | null = null;

function audio() {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx ??= new Ctor();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function bell(ac: AudioContext, freq: number, at: number, gain = 0.18, decay = 1.8) {
  const out = ac.createGain();
  out.gain.setValueAtTime(0, at);
  out.gain.linearRampToValueAtTime(gain, at + 0.008);
  out.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  out.connect(ac.destination);
  // inharmonic partials give the metallic, bell-like timbre
  for (const [ratio, amp] of [
    [1, 1],
    [2.76, 0.45],
    [5.4, 0.22],
    [8.93, 0.1],
  ] as const) {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = "sine";
    osc.frequency.value = freq * ratio;
    g.gain.value = amp;
    osc.connect(g).connect(out);
    osc.start(at);
    osc.stop(at + decay);
  }
}

function shimmer(ac: AudioContext, at: number, duration = 1.2) {
  const length = Math.floor(ac.sampleRate * duration);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const t = i / length;
    // bursts of filtered noise, like little jingle bells
    const pulse = Math.max(0, Math.sin(t * Math.PI * 14)) ** 8;
    data[i] = (Math.random() * 2 - 1) * pulse * (1 - t);
  }
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const hp = ac.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 6000;
  const g = ac.createGain();
  g.gain.value = 0.06;
  src.connect(hp).connect(g).connect(ac.destination);
  src.start(at);
}

export function playRevealChime() {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + 0.02;
  shimmer(ac, t, 1.4);
  [1046.5, 1318.5, 1568, 2093].forEach((f, i) => bell(ac, f, t + 0.12 + i * 0.11, 0.12, 2.2));
}

export function playTick() {
  const ac = audio();
  if (!ac) return;
  bell(ac, 1760, ac.currentTime + 0.01, 0.05, 0.4);
}

const KEY = "secret-santa:sound";
export const soundPreference = {
  get: () => (typeof window !== "undefined" ? window.localStorage.getItem(KEY) === "on" : false),
  set: (on: boolean) => window.localStorage.setItem(KEY, on ? "on" : "off"),
};
