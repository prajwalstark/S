import type { Metadata } from "next";
import { KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { ProfileForm } from "@/components/account/profile-form";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { formatDateTime } from "@/lib/format";
import { requireUser } from "@/server/auth";
import { isDeliverable } from "@/server/email";

export const metadata: Metadata = { title: "Account" };

const ROLE_LABEL = { admin: "Administrator", participant: "Member", guest: "Guest account" } as const;

export default async function AccountPage() {
  const user = await requireUser("/account");
  const { profile } = user;
  const realEmail = user.email && isDeliverable(user.email) ? user.email : null;

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-center gap-5">
        <Avatar name={profile.full_name || profile.username || "You"} size="xl" />
        <div>
          <p className="eyebrow mb-2">Account</p>
          <h1 className="font-display text-4xl font-[350] tracking-tight text-snow">{profile.full_name}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-mist">
            <Badge tone={user.role === "admin" ? "gold" : "neutral"}>{ROLE_LABEL[user.role]}</Badge>
            {profile.username && <span>@{profile.username}</span>}
            {realEmail && <span>{realEmail}</span>}
          </div>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader eyebrow="Profile" title="How others see you" description="Your Secret Santa sees your name and bio alongside your wishlist." />
          <ProfileForm fullName={profile.full_name} bio={profile.bio ?? ""} />
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader eyebrow="Security" title="Sign-in" />
            <dl className="space-y-3 text-sm">
              <Row label="Sign-in with">{profile.username && !realEmail ? `Username @${profile.username}` : (realEmail ?? "—")}</Row>
              <Row label="Last sign-in">{profile.last_login_at ? formatDateTime(profile.last_login_at) : "—"}</Row>
              <Row label="Member since">{formatDateTime(profile.created_at)}</Row>
            </dl>
            <div className="mt-6 flex flex-wrap gap-3">
              <ButtonLink href="/change-password?next=/account" variant="secondary" size="sm">
                <KeyRound className="size-4" aria-hidden="true" /> Change password
              </ButtonLink>
              <form action="/signout" method="post">
                <button type="submit" className="inline-flex h-9 items-center gap-2 rounded-full px-4 text-[0.8125rem] text-frost transition-colors hover:bg-white/[0.06] hover:text-snow">
                  <LogOut className="size-4" aria-hidden="true" /> Sign out
                </button>
              </form>
            </div>
          </Card>
          <Card className="text-sm text-mist">
            <p className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-evergreen-400" aria-hidden="true" />
              <span>
                Your role and permissions are managed by the site administrators and can&apos;t be changed from here.
                {user.role === "guest" && " Guest accounts can join the exchanges they were assigned to, keep a wishlist and reveal their person."}
                {" "}Need to remove your account? Ask an administrator.
              </span>
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-white/[0.05] pb-3 last:border-0 last:pb-0">
      <dt className="text-mist">{label}</dt>
      <dd className="text-right text-snow">{children}</dd>
    </div>
  );
}
