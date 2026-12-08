import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NewPasswordForm } from "@/components/auth/auth-forms";
import { getSessionUser } from "@/server/auth";

export const metadata: Metadata = { title: "Choose a new password" };

/** Reached from the recovery email (the /auth/confirm route establishes the session). */
export default async function ResetPasswordPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login?error=link");
  return (
    <div className="[animation:dialog-in_0.7s_var(--ease-cinematic)_both]">
      <p className="eyebrow mb-4">Account recovery</p>
      <h1 className="font-display text-4xl font-[350] tracking-tight text-snow sm:text-5xl">Choose a new password.</h1>
      <p className="mt-3 text-frost">Make it memorable for you and impossible for anyone else.</p>
      <div className="mt-10">
        <NewPasswordForm next="/dashboard" />
      </div>
    </div>
  );
}
