import type { ReactNode } from "react";
import { AppHeader } from "@/components/site/app-header";
import { requireUser } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await requireUser();
  return (
    <div className="app-atmosphere min-h-svh">
      <AppHeader name={user.profile.full_name} role={user.role} />
      <main id="main" className="mx-auto max-w-7xl px-4 pb-24 pt-10 sm:px-6 sm:pt-14">
        {children}
      </main>
    </div>
  );
}
