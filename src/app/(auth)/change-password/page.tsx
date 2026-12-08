import type { Metadata } from "next";
import { NewPasswordForm } from "@/components/auth/auth-forms";
import { FormAlert } from "@/components/forms/form-alert";
import { safeNext } from "@/server/actions";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Set your password" };

/** Forced after signing in with a temporary password (and available any time). */
export default async function ChangePasswordPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const user = await requireUser("/change-password", { allowPasswordChange: true });
  const forced = user.profile.must_change_password;
  return (
    <div className="[animation:dialog-in_0.7s_var(--ease-cinematic)_both]">
      <p className="eyebrow mb-4">{forced ? "First sign-in" : "Security"}</p>
      <h1 className="font-display text-4xl font-[350] tracking-tight text-snow sm:text-5xl">
        {forced ? `Welcome, ${user.profile.full_name.split(" ")[0]}.` : "Change your password."}
      </h1>
      <p className="mt-3 text-frost">
        {forced ? "You signed in with a temporary password. Choose your own to continue." : "Pick a new password for your account."}
      </p>
      <div className="mt-10 space-y-6">
        {forced && <FormAlert tone="info">For your security, temporary passwords can only be used once.</FormAlert>}
        <NewPasswordForm next={next} submitLabel={forced ? "Save and continue" : "Update password"} />
      </div>
    </div>
  );
}
