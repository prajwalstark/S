import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Hourglass, UserCheck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { SeatResponse } from "@/components/events/seat-response";
import { RevealExperience } from "@/components/reveal/reveal-experience";
import { formatBudget } from "@/lib/format";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { EventRow, MyAssignment } from "@/lib/types";
import { requireUser } from "@/server/auth";
import { withImageUrls } from "@/server/wishlist";

export const metadata: Metadata = { title: "Your Secret Santa", robots: { index: false } };

export default async function RevealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  await requireUser(`/events/${id}/reveal`);
  const supabase = await createSupabaseServerClient();
  const { data: event } = await supabase.from("events").select("id, name, budget_min, budget_max, currency").eq("id", id).maybeSingle<Pick<EventRow, "id" | "name" | "budget_min" | "budget_max" | "currency">>();
  if (!event) notFound();
  const { data } = await supabase.rpc("get_my_assignment", { p_event: id });
  const assignment = (data ?? { state: "not_member" }) as MyAssignment;
  const budget = formatBudget(event.budget_min, event.budget_max, event.currency);

  return (
    <div>
      <Link href={`/events/${id}`} className="inline-flex items-center gap-2 text-sm text-mist hover:text-snow">
        <ArrowLeft className="size-4" aria-hidden="true" /> {event.name}
      </Link>

      {assignment.state === "ready" || assignment.state === "revealed" ? (
        <RevealExperience
          eventId={id}
          eventName={event.name}
          budget={budget}
          initialRecipient={assignment.state === "revealed" ? await withImageUrls(assignment.recipient) : null}
        />
      ) : (
        <div className="mx-auto mt-16 max-w-xl">
          {assignment.state === "not_drawn" && (
            <EmptyState
              icon={<Hourglass className="size-6" aria-hidden="true" />}
              title="Names haven't been drawn yet"
              description="The organizer will draw names soon. We'll email you when your person is ready."
              action={<ButtonLink href="/wishlist">Polish my wishlist</ButtonLink>}
            />
          )}
          {assignment.state === "not_joined" && (
            <EmptyState
              icon={<UserCheck className="size-6" aria-hidden="true" />}
              title="Accept your seat first"
              description="Join the exchange to take part and reveal your person."
              action={<SeatResponse eventId={id} />}
            />
          )}
          {assignment.state === "not_member" && (
            <EmptyState
              icon={<UserCheck className="size-6" aria-hidden="true" />}
              title="You're not in this draw"
              description="Only participants have a Secret Santa match for this exchange."
              action={<ButtonLink href={`/events/${id}`}>Back to the exchange</ButtonLink>}
            />
          )}
        </div>
      )}
    </div>
  );
}
