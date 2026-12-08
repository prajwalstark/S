import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { SupabaseNotice } from "@/components/auth/supabase-notice";
import { safeNext } from "@/server/actions";
import { getSessionUser } from "@/server/auth";

export const metadata: Metadata = { title: "Sign in" };

const NOTICES: Record<string, { tone: "error" | "success" | "info"; text: string }> = {
  deactivated: { tone: "error", text: "This account has been deactivated. Please contact your organizer." },
  link: { tone: "error", text: "That link has expired or was already used. Please request a new one." },
  signed_out: { tone: "success", text: "You've been signed out. See you soon!" },
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const user = await getSessionUser();
  if (user && user.profile.status === "active") redirect(next);

  const notice = params.error ? NOTICES[params.error] : params.signed_out ? NOTICES.signed_out : undefined;

  return (
    <div className="[animation:dialog-in_0.7s_var(--ease-cinematic)_both]">
      <p className="eyebrow mb-4">Welcome back</p>
      <h1 className="font-display text-4xl font-[350] tracking-tight text-snow sm:text-5xl">Sign in to the magic.</h1>
      <p className="mt-3 text-frost">Your exchanges, your wishlist and your Secret Santa are waiting.</p>
      <div className="mt-10">
        <SupabaseNotice />
        <LoginForm next={next} initialMode={params.mode === "guest" ? "username" : "email"} notice={notice} />
      </div>
      <p className="mt-8 text-center text-sm text-mist">
        New here?{" "}
        <Link href={`/signup?next=${encodeURIComponent(next)}`} className="text-gold-300 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
