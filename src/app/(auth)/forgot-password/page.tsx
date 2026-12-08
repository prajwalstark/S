import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/auth-forms";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPasswordPage() {
  return (
    <div className="[animation:dialog-in_0.7s_var(--ease-cinematic)_both]">
      <p className="eyebrow mb-4">Account recovery</p>
      <h1 className="font-display text-4xl font-[350] tracking-tight text-snow sm:text-5xl">Forgot your password?</h1>
      <p className="mt-3 text-frost">Enter your email or username and we&apos;ll send a secure link to choose a new one.</p>
      <div className="mt-10">
        <ForgotPasswordForm />
      </div>
      <p className="mt-8 text-center text-sm text-mist">
        Remembered it?{" "}
        <Link href="/login" className="text-gold-300 hover:underline">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
