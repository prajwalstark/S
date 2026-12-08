import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { EventPreviewCard, LinkProblem, type EventPreview } from "@/components/invite/event-preview-card";
import { JoinButton } from "@/components/invite/invite-actions";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/server/auth";

export const metadata: Metadata = { title: "Join an exchange", robots: { index: false, follow: false } };

type Preview = EventPreview & { registration_open: boolean; participant_count: number; is_member: boolean; event_id: string | null };

export default async function JoinCodePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!isSupabaseConfigured() || !/^[A-Za-z0-9_-]{32,128}$/.test(code)) return <Invalid />;

  const supabase = await createSupabaseServerClient();
  const [{ data }, user] = await Promise.all([supabase.rpc("get_event_preview", { p_code: code }), getSessionUser()]);
  const event = data as Preview | null;
  if (!event) return <Invalid />;

  if (event.is_member && event.event_id) {
    return (
      <EventPreviewCard event={event} eyebrow="You're already in">
        <ButtonLink href={`/events/${event.event_id}`} variant="festive" size="lg">
          Open the exchange
        </ButtonLink>
      </EventPreviewCard>
    );
  }

  if (event.status === "archived" || event.status === "completed") {
    return (
      <LinkProblem title="This exchange has wrapped up" action={<ButtonLink href="/events/new">Start your own</ButtonLink>}>
        {event.name} is finished. Why not host the next one?
      </LinkProblem>
    );
  }

  if (!event.registration_open || event.status !== "planning") {
    return (
      <EventPreviewCard event={event} eyebrow="Registration closed">
        <p className="mx-auto max-w-md text-frost">
          {event.status === "drawn" ? "Names have already been drawn for this exchange." : `${event.organizer_name} has closed sign-ups for now.`} If you think you should be in it, ask the organizer to add you.
        </p>
      </EventPreviewCard>
    );
  }

  const next = encodeURIComponent(`/join/${code}`);
  return (
    <EventPreviewCard event={event} eyebrow="You're invited to a Secret Santa">
      {user ? (
        user.profile.must_change_password ? (
          <ButtonLink href={`/change-password?next=${next}`} size="lg">
            Set your password to continue
          </ButtonLink>
        ) : (
          <JoinButton code={code} defaultName={user.profile.full_name || user.profile.username || ""} />
        )
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
          <ButtonLink href={`/signup?next=${next}`} variant="festive" size="lg">
            Create an account to join
          </ButtonLink>
          <ButtonLink href={`/login?next=${next}`} variant="secondary" size="lg">
            I have an account
          </ButtonLink>
        </div>
      )}
    </EventPreviewCard>
  );
}

function Invalid() {
  return (
    <LinkProblem title="That invite link isn't valid" action={<ButtonLink href="/join">Try another code</ButtonLink>}>
      Double-check the link your organizer shared — it may have been cut off.
    </LinkProblem>
  );
}
