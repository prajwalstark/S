"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Gift, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { revealAction } from "@/app/(app)/events/actions";
import { Button } from "@/components/ui/button";
import type { RecipientPayload } from "@/lib/types";
import { cn } from "@/lib/cn";
import { Gift3D, type GiftPhase } from "./gift-3d";
import { Confetti } from "./confetti";
import { RecipientView } from "./recipient-view";
import { playRevealChime, playTick, soundPreference } from "./sound";

export function RevealExperience({ eventId, eventName, budget, initialRecipient }: { eventId: string; eventName: string; budget: string; initialRecipient: RecipientPayload | null }) {
  const [phase, setPhase] = useState<GiftPhase>("idle");
  const [recipient, setRecipient] = useState<RecipientPayload | null>(initialRecipient);
  const [showRecipient, setShowRecipient] = useState(Boolean(initialRecipient));
  const [confetti, setConfetti] = useState(0);
  const [sound, setSound] = useState(false);
  const [replayKey, setReplayKey] = useState(0);
  const resultRef = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    setSound(soundPreference.get()); // eslint-disable-line react-hooks/set-state-in-effect -- localStorage is client-only
    const t = timers.current;
    return () => t.forEach(window.clearTimeout);
  }, []);

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    soundPreference.set(next);
    if (next) playTick();
  };

  const open = (payload: RecipientPayload) => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setRecipient(payload);
    setPhase("open");
    if (sound) playRevealChime();
    const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, reduced ? 0 : ms));
    later(1500, () => setConfetti((c) => c + 1));
    later(2300, () => {
      setShowRecipient(true);
      later(500, () => resultRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" }));
    });
  };

  const reveal = async () => {
    if (phase !== "idle") return;
    if (recipient) {
      open(recipient);
      return;
    }
    setPhase("anticipate");
    if (sound) playTick();
    const started = Date.now();
    const res = await revealAction(eventId);
    if (!res.ok) {
      setPhase("idle");
      toast.error(res.error);
      return;
    }
    // let the anticipation breathe for a moment
    const wait = Math.max(0, 900 - (Date.now() - started));
    timers.current.push(window.setTimeout(() => open(res.data.recipient), wait));
  };

  const replay = () => {
    setShowRecipient(false);
    setPhase("idle");
    setReplayKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const alreadyRevealed = Boolean(initialRecipient);

  return (
    <div className="relative">
      <Confetti fire={confetti} />
      <div className="absolute right-0 top-0 z-10">
        <button
          type="button"
          onClick={toggleSound}
          aria-pressed={sound}
          className="flex items-center gap-2 rounded-full border border-white/10 bg-midnight-950/50 px-3.5 py-2 text-xs text-mist backdrop-blur hover:text-snow"
        >
          {sound ? <Volume2 className="size-4 text-gold-300" aria-hidden="true" /> : <VolumeX className="size-4" aria-hidden="true" />}
          Festive sound {sound ? "on" : "off"}
        </button>
      </div>

      {(!alreadyRevealed || replayKey > 0) && (
        <section className="flex min-h-[calc(100svh-10rem)] flex-col items-center justify-center pb-10 pt-12 text-center">
          <p className="eyebrow">{eventName}</p>
          <h1
            className={cn(
              "mt-5 max-w-3xl font-display text-[clamp(2.4rem,6vw,4.75rem)] font-[350] leading-[1.02] tracking-[-0.03em] text-snow transition-all duration-1000",
              phase === "open" && "opacity-40 blur-[2px]",
            )}
          >
            Your Secret Santa Surprise <em className="text-gold-sheen italic">Is Waiting…</em>
          </h1>
          <div className="relative mt-4">
            <Gift3D key={replayKey} phase={phase} onActivate={reveal} label={phase === "idle" ? "Open your gift to reveal your person" : "Your gift is opening"} />
          </div>
          <div className={cn("transition-all duration-700", phase !== "idle" && phase !== "anticipate" ? "pointer-events-none translate-y-4 opacity-0" : "")}>
            <Button size="lg" variant="festive" onClick={reveal} loading={phase === "anticipate"} className="uppercase tracking-[0.2em]">
              <Gift className="size-4" aria-hidden="true" />
              Reveal my person
            </Button>
            <p className="mt-4 text-sm text-mist">Private to you. Nobody else — not even the organizer — can see who you drew.</p>
          </div>
        </section>
      )}

      <div ref={resultRef} className="scroll-mt-24" aria-live="polite">
        {recipient && showRecipient && (
          <div className="mx-auto max-w-3xl [animation:dialog-in_1s_var(--ease-cinematic)_both]">
            <RecipientView recipient={recipient} budget={budget} />
            <div className="mt-10 flex justify-center">
              <Button variant="ghost" onClick={replay}>
                <RotateCcw className="size-4" aria-hidden="true" /> Replay the reveal
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
