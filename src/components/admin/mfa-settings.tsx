"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ShieldCheck, ShieldOff, Smartphone } from "lucide-react";
import { confirmMfaEnrollmentAction, removeMfaFactorAction, startMfaEnrollmentAction } from "@/app/admin/_actions/auth";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input, Label } from "@/components/ui/field";

type Factor = { id: string; friendly_name?: string | null; created_at: string };

export function MfaSettings({ factors }: { factors: Factor[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [enrolling, setEnrolling] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Factor | null>(null);

  if (enrolling) {
    return (
      <div className="space-y-5">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-frost">
          <li>Open an authenticator app (1Password, Google Authenticator, Authy…).</li>
          <li>Scan the code, or enter the setup key manually.</li>
          <li>Type the 6-digit code it shows to finish.</li>
        </ol>
        <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          {/* eslint-disable-next-line @next/next/no-img-element -- data: URI SVG from Supabase */}
          <img src={enrolling.qr} alt="QR code for your authenticator app" className="size-44 rounded-xl bg-white p-2" />
          <div className="min-w-0 flex-1 space-y-4">
            <div>
              <p className="text-xs text-mist">Setup key</p>
              <p className="break-all font-mono text-sm text-snow">{enrolling.secret}</p>
            </div>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                start(async () => {
                  setError(null);
                  const res = await confirmMfaEnrollmentAction(enrolling.factorId, code);
                  if (res.ok) {
                    toast.success(res.message);
                    setEnrolling(null);
                    setCode("");
                    router.refresh();
                  } else setError(res.error);
                });
              }}
            >
              <FormAlert>{error}</FormAlert>
              <div>
                <Label htmlFor="mfa-code">6-digit code</Label>
                <Input
                  id="mfa-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  className="font-mono text-lg tracking-[0.4em]"
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" loading={pending} disabled={code.length !== 6}>
                  Verify & turn on
                </Button>
                <Button type="button" variant="ghost" onClick={() => setEnrolling(null)}>
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {factors.length ? (
        <>
          <FormAlert tone="success">
            <span className="flex items-center gap-2">
              <ShieldCheck className="size-4" aria-hidden="true" /> Two-factor authentication is on. Admin access requires a code at every sign-in.
            </span>
          </FormAlert>
          <ul className="divide-y divide-white/[0.05] rounded-xl border border-white/[0.06]">
            {factors.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="flex items-center gap-2 text-frost">
                  <Smartphone className="size-4 text-dusk" aria-hidden="true" /> {f.friendly_name || "Authenticator app"}
                </span>
                <Button size="sm" variant="ghost" className="hover:text-crimson-300" onClick={() => setRemoving(f)}>
                  <ShieldOff className="size-4" aria-hidden="true" /> Remove
                </Button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <FormAlert tone="info">Two-factor authentication is off. Turn it on so a stolen password alone can&apos;t open the control center.</FormAlert>
          <Button
            loading={pending}
            onClick={() =>
              start(async () => {
                const res = await startMfaEnrollmentAction();
                if (res.ok) setEnrolling(res.data);
                else toast.error(res.error);
              })
            }
          >
            <ShieldCheck className="size-4" aria-hidden="true" /> Set up an authenticator app
          </Button>
        </>
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        loading={pending}
        title="Remove this authenticator?"
        description="Admin sign-in will only need your password until you add a new one."
        confirmLabel="Remove"
        onConfirm={() =>
          start(async () => {
            const res = await removeMfaFactorAction(removing!.id);
            setRemoving(null);
            if (res.ok) {
              toast.success(res.message);
              router.refresh();
            } else toast.error(res.error);
          })
        }
      />
    </div>
  );
}
