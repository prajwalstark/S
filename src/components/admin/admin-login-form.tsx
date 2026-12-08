"use client";

import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { adminSignInAction, adminVerifyMfaAction } from "@/app/admin/_actions/auth";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useActionForm } from "@/hooks/use-action-form";
import { adminMfaCodeSchema } from "@/lib/validation/admin";
import { adminSignInSchema } from "@/lib/validation/auth";

export function AdminLoginForm({ next, initialStep = "password", notice }: { next: string; initialStep?: "password" | "mfa"; notice?: string }) {
  const [step, setStep] = useState(initialStep);
  return step === "mfa" ? <MfaStep next={next} /> : <PasswordStep next={next} notice={notice} onMfa={() => setStep("mfa")} />;
}

function PasswordStep({ next, notice, onMfa }: { next: string; notice?: string; onMfa: () => void }) {
  const { form, submit, pending, formError } = useActionForm({
    schema: adminSignInSchema,
    action: adminSignInAction,
    defaultValues: { identifier: "", password: "", next },
    onSuccess: ({ data }) => {
      if (data?.step === "mfa") onMfa();
    },
  });
  const errors = form.formState.errors;
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {notice && <FormAlert tone="error">{notice}</FormAlert>}
      <FormAlert>{formError}</FormAlert>
      <Field label="Email or username" error={errors.identifier?.message}>
        {(a) => <Input {...a} {...form.register("identifier")} autoComplete="username" autoCapitalize="none" spellCheck={false} />}
      </Field>
      <Field label="Password" error={errors.password?.message}>
        {(a) => <Input {...a} {...form.register("password")} type="password" autoComplete="current-password" />}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Sign in securely
      </Button>
    </form>
  );
}

function MfaStep({ next }: { next: string }) {
  const { form, submit, pending, formError } = useActionForm({
    schema: adminMfaCodeSchema,
    action: adminVerifyMfaAction,
    defaultValues: { code: "", next },
  });
  return (
    <>
      <form onSubmit={submit} noValidate className="space-y-5">
        <FormAlert tone="info">
          <span className="flex items-center gap-2">
            <ShieldCheck className="size-4 shrink-0" aria-hidden="true" /> Enter the 6-digit code from your authenticator app.
          </span>
        </FormAlert>
        <FormAlert>{formError}</FormAlert>
        <Field label="Authentication code" error={form.formState.errors.code?.message}>
          {(a) => (
            <Input
              {...a}
              {...form.register("code")}
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              className="text-center font-mono text-2xl tracking-[0.5em]"
            />
          )}
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          Verify
        </Button>
      </form>
      <form action="/signout?to=admin" method="post" className="mt-4 text-center">
        <button type="submit" className="text-sm text-mist underline-offset-4 hover:text-frost hover:underline">
          Use a different account
        </button>
      </form>
    </>
  );
}
