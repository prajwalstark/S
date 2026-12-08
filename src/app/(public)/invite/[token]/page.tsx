import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { EventPreviewCard, LinkProblem, type EventPreview } from "@/components/invite/event-preview-card";
import { InviteResponse } from "@/components/invite/invite-actions";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/server/auth";

export const metadata: Metadata = { title: "You're invited", robots: { index: false, follow: false } };

type Invitation = {
  event: EventPreview;
  participant: { display_name: string; status: "pending" | "joined" | "declined" };
  invitation_status: string;
  email_hint: string | null;
  expired: boolean;
  claimed: boolean;
  claimed_by_me: boolean;
  already_member: boolean;
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isSupabaseConfigured() || !/^[A-Za-z0-9_-]{32,128}$/.test(token)) return <Invalid />;

  const supabase = await createSupabaseServerClient();
  const [{ data }, user] = await Promise.all([supabase.rpc("get_invitation", { p_token: token }), getSessionUser()]);
  const inv = data as Invitation | null;
  if (!inv) return <Invalid />;

  const { event, participant } = inv;
  const first = participant.display_name.split(/\s+/)[0];

  if (inv.expired || event.status === "archived") {
    return (
      <LinkProblem title="This invitation has expired" action={<ButtonLink href="/">Back to the magic</ButtonLink>}>
        Ask {event.organizer_name} to send you a fresh link for <strong className="text-snow">{event.name}</strong>.
      </LinkProblem>
    );
  }

  if (inv.claimed_by_me && participant.status === "joined") {
    return (
      <EventPreviewCard event={event} eyebrow="You're already in" greeting={`Welcome back, ${first}.`}>
        <ButtonLink href="/dashboard" variant="festive" size="lg">
          Go to my exchanges
        </ButtonLink>
      </EventPreviewCard>
    );
  }

  if (inv.claimed && !inv.claimed_by_me) {
    return (
      <LinkProblem title="This invitation was already used" action={<ButtonLink href={user ? "/dashboard" : "/login"}>{user ? "Go to my exchanges" : "Sign in"}</ButtonLink>}>
        It has been claimed by another account. If that wasn&apos;t you, please let {event.organizer_name} know.
      </LinkProblem>
    );
  }

  if (user && inv.already_member) {
    return (
      <LinkProblem title="You're already part of this exchange" action={<ButtonLink href="/dashboard">Go to my exchanges</ButtonLink>}>
        This invitation is for {participant.display_name}. Each person can only hold one seat in {event.name}.
      </LinkProblem>
    );
  }

  const drawn = event.status !== "planning";
  return (
    <EventPreviewCard
      event={event}
      eyebrow={participant.status === "declined" ? "You declined — still time to change your mind" : "You're invited"}
      greeting={
        <>
          Dear <span className="text-snow">{first}</span>, {event.organizer_name} would love you to join their Secret Santa.
        </>
      }
    >
      {user && inv.email_hint && user.email && !emailMatches(user.email, inv.email_hint) && (
        <p className="mx-auto mb-6 max-w-md text-sm text-mist">
          This invitation was sent to {inv.email_hint}. You&apos;re signed in as {user.email} — accepting will link it to this account.
        </p>
      )}
      <InviteResponse token={token} signedIn={Boolean(user)} canDecline={!drawn && participant.status !== "declined"} />
    </EventPreviewCard>
  );
}

function emailMatches(email: string, hint: string) {
  const [local, domain] = email.toLowerCase().split("@");
  const [hLocal, hDomain] = hint.toLowerCase().split("@");
  return domain === hDomain && local[0] === hLocal[0];
}

function Invalid() {
  return (
    <LinkProblem title="We couldn't find that invitation" action={<ButtonLink href="/join">Enter an invite code</ButtonLink>}>
      The link may be incomplete or mistyped. Try opening it again from your email.
    </LinkProblem>
  );
}
