import { CheckCircle2, CircleDashed, KeyRound } from "lucide-react";
import { AdminPageHeader } from "@/components/admin/admin-ui";
import { MfaSettings } from "@/components/admin/mfa-settings";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/server/auth";
import { isEmailConfigured } from "@/server/email";
import { isServiceRoleConfigured, serverEnv } from "@/server/env";

export const metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  await requireAdmin("/admin/settings");
  const supabase = await createSupabaseServerClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const verified = (factors?.totp ?? []).filter((f) => f.status === "verified");

  // Only booleans leave the server — never the values themselves.
  const checks = [
    { label: "Supabase project URL & publishable key", ok: Boolean(publicEnv.supabaseUrl && publicEnv.supabaseAnonKey) },
    { label: "Service role key (server-only)", ok: isServiceRoleConfigured() },
    { label: "Resend email delivery", ok: isEmailConfigured() },
    { label: "Reminder job secret (CRON_SECRET)", ok: Boolean(serverEnv.cronSecret) },
    { label: "Public site URL", ok: Boolean(publicEnv.siteUrl && !publicEnv.siteUrl.includes("localhost")) },
  ];

  return (
    <>
      <AdminPageHeader eyebrow="Settings" title="Security & configuration" description="Your own administrator security, plus the health of the services this app depends on." />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader eyebrow="Your account" title="Two-factor authentication" description="Optional but strongly recommended. Once on, the database itself refuses admin access without a verified code (aal2)." />
          <MfaSettings factors={verified.map((f) => ({ id: f.id, friendly_name: f.friendly_name, created_at: f.created_at }))} />
          <div className="mt-6 border-t border-white/[0.06] pt-6">
            <ButtonLink href="/change-password?next=/admin/settings" variant="secondary" size="sm">
              <KeyRound className="size-4" aria-hidden="true" /> Change my password
            </ButtonLink>
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader eyebrow="System" title="Service configuration" />
            <ul className="space-y-3 text-sm">
              {checks.map((c) => (
                <li key={c.label} className="flex items-center justify-between gap-3">
                  <span className="text-frost">{c.label}</span>
                  {c.ok ? (
                    <span className="flex items-center gap-1.5 text-evergreen-400">
                      <CheckCircle2 className="size-4" aria-hidden="true" /> Configured
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-gold-300">
                      <CircleDashed className="size-4" aria-hidden="true" /> Not set
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader eyebrow="Policies" title="Passwords & access" />
            <ul className="list-disc space-y-2 pl-5 text-sm text-frost">
              <li>Passwords: at least 10 characters, mixing letters and numbers; hashed by Supabase Auth and never stored, logged or displayed.</li>
              <li>Accounts created here get a temporary password and must choose a new one at first sign-in.</li>
              <li>Sign-in is rate-limited per account and per IP; the admin sign-in fails closed if the limiter is unavailable.</li>
              <li>Roles live in a table only administrators can change (through audited functions); users can&apos;t change their own role or status.</li>
              <li>Assignments are readable only by administrators; participants see only their own recipient, after revealing.</li>
              <li>Deactivated accounts are blocked at sign-in and on every request.</li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
