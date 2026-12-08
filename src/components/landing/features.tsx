import { BellRing, CalendarHeart, Gift, ListChecks, Lock, ShieldCheck, Shuffle, Users } from "lucide-react";
import { Reveal } from "./reveal";

const FEATURES = [
  {
    icon: Lock,
    title: "Private by design",
    body: "Only you ever see who you're giving to. Organizers run the exchange without peeking.",
    span: "lg:col-span-2",
  },
  {
    icon: Shuffle,
    title: "A perfect draw",
    body: "Nobody draws themselves, everyone gives once and receives once.",
  },
  {
    icon: Users,
    title: "Smart exclusions",
    body: "Keep partners and housemates from drawing each other.",
  },
  {
    icon: ListChecks,
    title: "Wishlists with taste",
    body: "Ideas, links, inspiration images, interests and sizes — visible only to your Secret Santa.",
    span: "lg:col-span-2",
  },
  {
    icon: BellRing,
    title: "Invites & reminders",
    body: "Beautiful email invitations, a shareable link and gentle nudges before the big day.",
  },
  {
    icon: CalendarHeart,
    title: "Budget & countdown",
    body: "One budget, one date, and a countdown that builds the anticipation.",
  },
  {
    icon: ShieldCheck,
    title: "Organizer controls",
    body: "Manage guests, regenerate before reveals, lock the draw, archive when the magic is done.",
  },
  {
    icon: Gift,
    title: "A reveal to remember",
    body: "Unwrap your person with ribbon, light and a little confetti.",
  },
];

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="relative scroll-mt-24 bg-midnight-950 px-5 pb-32 sm:px-10 lg:px-16">
      <div className="mx-auto max-w-[90rem]">
        <div className="grid gap-10 border-t border-white/[0.06] pt-20 lg:grid-cols-[1fr_1.4fr] lg:gap-20 lg:pt-28">
          <Reveal className="lg:sticky lg:top-32 lg:self-start">
            <p className="eyebrow mb-5">Made for the magic</p>
            <h2 id="features-title" className="font-display text-[clamp(2.2rem,4.6vw,4rem)] font-[350] leading-[1.02] tracking-[-0.03em] text-snow">
              Everything an exchange needs. <span className="italic text-frost/70">Nothing it doesn&apos;t.</span>
            </h2>
            <p className="mt-6 max-w-md text-base leading-relaxed text-frost">
              Thoughtful details for organizers, delightful moments for everyone else — and privacy that&apos;s enforced by the
              database, not just hidden in the interface.
            </p>
          </Reveal>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f, i) => (
              <Reveal
                as="li"
                key={f.title}
                delay={(i % 3) * 90}
                className={`surface group relative overflow-hidden rounded-3xl p-6 transition-colors duration-500 hover:border-gold-400/30 ${f.span ?? ""}`}
              >
                <div aria-hidden="true" className="absolute -right-10 -top-10 size-32 rounded-full bg-gold-300/0 blur-3xl transition-colors duration-700 group-hover:bg-gold-300/15" />
                <f.icon className="size-5 text-gold-300" strokeWidth={1.5} aria-hidden="true" />
                <h3 className="mt-6 font-display text-xl text-snow">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-frost/90">{f.body}</p>
              </Reveal>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
