import type { ReactNode } from "react";
import { Logo } from "@/components/ui/logo";

/** Split-screen, cinematic frame for every authentication screen. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-svh bg-midnight-950 lg:grid-cols-[1.1fr_1fr]">
      <aside aria-hidden="true" className="relative hidden overflow-hidden lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_50%_100%,#1b2a5e_0%,#0a1230_45%,#03050d_100%)]" />
        <div className="absolute inset-0 scale-105 bg-cover bg-center [animation:fade-in_2s_ease_both]" style={{ backgroundImage: "url(/story/frame-12.jpg)" }} />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,transparent_55%,var(--color-midnight-950)_100%),linear-gradient(0deg,rgb(3_5_13/0.85)_0%,transparent_45%)]" />
        <div className="absolute inset-x-12 bottom-14">
          <p className="eyebrow mb-4">Chapter VII · Your Turn</p>
          <p className="max-w-md font-display text-4xl font-[350] leading-tight tracking-tight text-snow">
            The best gifts aren&apos;t always wrapped. <em className="text-gold-sheen italic">They&apos;re the memories we make.</em>
          </p>
        </div>
      </aside>
      <main id="main" className="app-atmosphere relative flex min-h-svh flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
        </div>
        <div className="flex flex-1 items-center justify-center py-12">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </main>
    </div>
  );
}
