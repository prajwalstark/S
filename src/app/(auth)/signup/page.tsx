import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignupForm } from "@/components/auth/auth-forms";
import { SupabaseNotice } from "@/components/auth/supabase-notice";
import { safeNext } from "@/server/actions";
import { getSessionUser } from "@/server/auth";

export const metadata: Metadata = { title: "Create an account" };

export default async function SignupPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const next = safeNext(params.next);
  if (await getSessionUser()) redirect(next);
  return (
    <div className="[animation:dialog-in_0.7s_var(--ease-cinematic)_both]">
      <p className="eyebrow mb-4">Join the magic</p>
      <h1 className="font-display text-4xl font-[350] tracking-tight text-snow sm:text-5xl">Create your account.</h1>
      <p className="mt-3 text-frost">Organize exchanges, keep a wishlist and discover who you&apos;re gifting.</p>
      <div className="mt-10">
        <SupabaseNotice />
        <SignupForm next={next} />
      </div>
      <p className="mt-8 text-center text-sm text-mist">
        Already have an account?{" "}
        <Link href={`/login?next=${encodeURIComponent(next)}`} className="text-gold-300 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
