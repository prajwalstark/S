import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AdminSidebar } from "@/components/admin/admin-sidebar";
import { requireAdmin } from "@/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Control Center", template: "%s · Control Center" },
  robots: { index: false, follow: false, nocache: true },
};

/**
 * The admin console. Access is decided on the server for every request
 * (requireAdmin → database is_admin(), MFA-aware); every page and server action
 * re-checks on its own. The URL being unlisted is not part of the security model.
 */
export default async function AdminConsoleLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin("/admin");
  return (
    <div className="min-h-svh bg-midnight-950 lg:flex">
      <AdminSidebar name={admin.profile.full_name} email={admin.email} />
      <main id="main" className="min-w-0 flex-1 bg-[radial-gradient(80%_50%_at_70%_0%,rgb(29_44_94/0.35),transparent_70%)] px-4 py-8 sm:px-8 lg:px-10 lg:py-10">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
