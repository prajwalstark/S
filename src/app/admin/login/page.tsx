import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Lock } from "lucide-react";
import { AdminLoginForm } from "@/components/admin/admin-login-form";
import { StarMark } from "@/components/ui/logo";
import { safeNext } from "@/server/actions";
import { checkAdmin } from "@/server/auth";

export const metadata: Metadata = { title: "Sign in", robots: { index: false, follow: false, nocache: true } };

export default async function AdminLoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const next = safeNext(params.next, "/admin").startsWith("/admin") ? safeNext(params.next, "/admin") : "/admin";
  const gate = await checkAdmin();
  if (gate.ok) redirect(next);

  const mfa = !gate.ok && gate.reason === "mfa_required";
  const notice =
    params.error === "forbidden"
      ? "That account can't access this area."
      : params.error === "deactivated"
        ? "This account has been deactivated."
        : undefined;

  return (
    <main id="main" className="grid min-h-svh place-items-center bg-midnight-950 bg-[radial-gradient(60%_50%_at_50%_0%,rgb(29_44_94/0.45),transparent_70%)] px-5 py-16">
      <div className="w-full max-w-sm [animation:dialog-in_0.7s_var(--ease-cinematic)_both]">
        <div className="mb-10 text-center">
          <StarMark className="mx-auto size-10" />
          <p className="mt-5 font-mono text-[0.625rem] uppercase tracking-[0.35em] text-crimson-300">Restricted</p>
          <h1 className="mt-3 font-display text-3xl text-snow">Control Center</h1>
          <p className="mt-2 flex items-center justify-center gap-1.5 text-sm text-mist">
            <Lock className="size-3.5" aria-hidden="true" /> Administrators only. Every sign-in is logged.
          </p>
        </div>
        <div className="surface rounded-2xl p-6 sm:p-7">
          <AdminLoginForm next={next} initialStep={mfa ? "mfa" : "password"} notice={notice} />
        </div>
      </div>
    </main>
  );
}
