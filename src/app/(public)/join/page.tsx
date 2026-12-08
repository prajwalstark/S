import type { Metadata } from "next";
import { JoinCodeForm } from "@/components/invite/join-code-form";
import { StarMark } from "@/components/ui/logo";

export const metadata: Metadata = { title: "Join an exchange" };

export default function JoinPage() {
  return (
    <div className="mx-auto w-full max-w-xl py-6 text-center [animation:dialog-in_0.7s_var(--ease-cinematic)_both]">
      <StarMark className="mx-auto size-12 [animation:float_6s_ease-in-out_infinite]" />
      <p className="eyebrow mt-6">Join an exchange</p>
      <h1 className="mt-3 font-display text-4xl font-[350] tracking-tight text-snow sm:text-5xl">
        Someone saved you <em className="text-gold-sheen italic">a seat.</em>
      </h1>
      <p className="mx-auto mt-4 max-w-md text-frost">Paste the invite link or code your organizer shared with you. Personal email invitations work here too.</p>
      <JoinCodeForm />
    </div>
  );
}
