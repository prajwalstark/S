import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CreateEventWizard } from "@/components/events/create-event-wizard";
import { nextChristmas } from "@/lib/format";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Start an exchange" };

export default async function NewEventPage() {
  const user = await requireUser("/events/new");
  if (user.role === "guest") redirect("/dashboard");
  const tz = "UTC";
  return (
    <div className="space-y-10">
      <header>
        <p className="eyebrow mb-3">New exchange</p>
        <h1 className="font-display text-4xl font-[350] tracking-tight text-snow sm:text-5xl">
          Start a little <em className="text-gold-sheen italic">magic.</em>
        </h1>
        <p className="mt-3 max-w-lg text-frost">Four quick steps. You can change everything later — until names are drawn.</p>
      </header>
      <CreateEventWizard organizerName={user.profile.full_name} defaultTimeZone={tz} defaultDate={`${nextChristmas().getFullYear()}-12-24T18:00`} />
    </div>
  );
}
