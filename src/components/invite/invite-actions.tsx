"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { acceptInvitationAction, declineInvitationAction, joinEventAction } from "@/app/(app)/events/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FormAlert } from "@/components/forms/form-alert";
import { Input, Label } from "@/components/ui/field";

/** Accept / decline buttons for a personal invitation (signed in or not). */
export function InviteResponse({ token, signedIn, canDecline }: { token: string; signedIn: boolean; canDecline: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [declining, setDeclining] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (declined) {
    return <FormAlert tone="info">You declined this invitation. Changed your mind? Just open this link again.</FormAlert>;
  }

  return (
    <div className="space-y-4">
      <FormAlert>{error}</FormAlert>
      <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
        {signedIn ? (
          <Button
            variant="festive"
            size="lg"
            loading={pending}
            onClick={() =>
              start(async () => {
                setError(null);
                const res = await acceptInvitationAction(token);
                if (res.ok) {
                  toast.success(res.message);
                  router.push(`/events/${res.data.eventId}`);
                } else setError(res.error);
              })
            }
          >
            Accept & join the exchange
          </Button>
        ) : (
          <>
            <Button variant="festive" size="lg" onClick={() => router.push(`/signup?next=${encodeURIComponent(`/invite/${token}`)}`)}>
              Create an account to join
            </Button>
            <Button variant="secondary" size="lg" onClick={() => router.push(`/login?next=${encodeURIComponent(`/invite/${token}`)}`)}>
              I have an account
            </Button>
          </>
        )}
      </div>
      {canDecline && (
        <button type="button" className="text-sm text-mist underline-offset-4 hover:text-frost hover:underline" onClick={() => setDeclining(true)}>
          I can&apos;t take part this year
        </button>
      )}
      <ConfirmDialog
        open={declining}
        onClose={() => setDeclining(false)}
        loading={pending}
        title="Decline this invitation?"
        description="The organizer will see that you can't take part. You can still accept later, as long as names haven't been drawn."
        confirmLabel="Decline invitation"
        onConfirm={() =>
          start(async () => {
            const res = await declineInvitationAction(token);
            setDeclining(false);
            if (res.ok) {
              setDeclined(true);
              router.refresh();
            } else setError(res.error);
          })
        }
      />
    </div>
  );
}

/** Join through an event's share link. */
export function JoinButton({ code, defaultName }: { code: string; defaultName: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="mx-auto max-w-sm space-y-4 text-left"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const res = await joinEventAction(code, name);
          if (res.ok) {
            toast.success(res.message);
            router.push(`/events/${res.data.eventId}`);
          } else setError(res.error);
        });
      }}
    >
      <FormAlert>{error}</FormAlert>
      <div>
        <Label htmlFor="display-name">How should the group see your name?</Label>
        <Input id="display-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </div>
      <Button type="submit" variant="festive" size="lg" className="w-full" loading={pending}>
        Join the exchange
      </Button>
    </form>
  );
}
