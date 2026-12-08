"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Lock, RotateCcw, Shuffle, Sparkles } from "lucide-react";
import { drawNamesAction, resetDrawAction } from "@/app/(app)/events/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";

export function DrawPanel({
  eventId,
  drawn,
  archived,
  locked,
  activeCount,
  revealedCount,
}: {
  eventId: string;
  drawn: boolean;
  archived: boolean;
  locked: boolean;
  activeCount: number;
  revealedCount: number;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState<"generate" | "regenerate" | "reset" | null>(null);
  const canRedo = drawn && revealedCount === 0 && !locked;

  const run = (kind: "generate" | "regenerate" | "reset") =>
    start(async () => {
      const res = kind === "reset" ? await resetDrawAction(eventId) : await drawNamesAction(eventId, kind);
      if (res.ok) {
        toast.success(res.message);
        const note = (res.data as { notifyMessage?: string | null } | undefined)?.notifyMessage;
        if (note) toast(note);
        setConfirm(null);
        router.refresh();
      } else toast.error(res.error);
    });

  const pct = activeCount ? Math.round((revealedCount / activeCount) * 100) : 0;

  return (
    <section className="relative overflow-hidden rounded-[1.75rem] border border-white/[0.08] bg-[linear-gradient(140deg,rgb(19_68_51/0.55),rgb(12_21_51/0.92)_60%)] p-7">
      <div aria-hidden="true" className="absolute -left-10 -top-10 size-40 rounded-full bg-evergreen-400/15 blur-3xl" />
      <p className="eyebrow">The draw</p>
      {!drawn ? (
        <>
          <h2 className="mt-3 font-display text-2xl text-snow">Ready when you are.</h2>
          <p className="mt-2 max-w-md text-sm text-frost">
            Nobody draws themselves, everyone gives exactly once and receives exactly once, and your exclusions are respected. Not even you will see who got whom.
          </p>
          <Button className="mt-6" variant="festive" disabled={archived || activeCount < 3} loading={pending && confirm === "generate"} onClick={() => setConfirm("generate")}>
            <Sparkles className="size-4" aria-hidden="true" /> Draw names
          </Button>
          {activeCount < 3 && <p className="mt-3 text-xs text-dusk">You need at least 3 people to draw names.</p>}
        </>
      ) : (
        <>
          <h2 className="mt-3 font-display text-2xl text-snow">Names are drawn.</h2>
          <div className="mt-5">
            <div className="flex items-baseline justify-between text-sm">
              <span className="text-frost">Revealed</span>
              <span className="tabular-nums text-snow">
                {revealedCount} / {activeCount}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="People who have revealed their match">
              <div className="h-full rounded-full bg-[linear-gradient(90deg,var(--color-gold-500),var(--color-gold-200))] transition-[width] duration-1000" style={{ width: `${pct}%` }} />
            </div>
          </div>
          {locked && (
            <p className="mt-4 flex items-center gap-2 text-sm text-gold-200">
              <Lock className="size-4" aria-hidden="true" /> Assignments are locked by an administrator.
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="secondary" size="sm" disabled={!canRedo || archived} onClick={() => setConfirm("regenerate")}>
              <Shuffle className="size-4" aria-hidden="true" /> Redraw
            </Button>
            <Button variant="ghost" size="sm" disabled={!canRedo || archived} onClick={() => setConfirm("reset")}>
              <RotateCcw className="size-4" aria-hidden="true" /> Reset draw
            </Button>
          </div>
          {!canRedo && !locked && <p className="mt-3 text-xs text-dusk">Someone has revealed their match, so the draw is final.</p>}
        </>
      )}

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        loading={pending}
        tone={confirm === "reset" ? "danger" : "primary"}
        title={confirm === "generate" ? "Draw names now?" : confirm === "regenerate" ? "Redraw all names?" : "Reset the draw?"}
        description={
          confirm === "generate"
            ? "Everyone who has joined will be able to reveal their person. People who were invited but haven't joined yet are included too."
            : confirm === "regenerate"
              ? "Everyone gets a fresh match. Nobody has revealed yet, so no secrets are spoiled."
              : "All matches are cleared and the exchange goes back to planning."
        }
        confirmLabel={confirm === "generate" ? "Draw names" : confirm === "regenerate" ? "Redraw" : "Reset"}
        onConfirm={() => {
          if (confirm) run(confirm);
        }}
      />
    </section>
  );
}
