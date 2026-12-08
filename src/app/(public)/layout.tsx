import type { ReactNode } from "react";
import { SiteHeader } from "@/components/site/site-header";
import { getSessionUser } from "@/server/auth";

/** Invitation, join and legal pages: open to visitors, aware of a session. */
export default async function PublicLayout({ children }: { children: ReactNode }) {
  const user = await getSessionUser();
  return (
    <div className="app-atmosphere relative min-h-svh">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[70vh] bg-[radial-gradient(70%_60%_at_50%_0%,rgb(212_175_95/0.10),transparent_70%)]" />
      <SiteHeader signedIn={Boolean(user)} />
      <main id="main" className="relative mx-auto flex min-h-svh w-full max-w-5xl flex-col px-5 pb-20 pt-28 sm:px-8 sm:pt-32">
        {children}
      </main>
    </div>
  );
}
