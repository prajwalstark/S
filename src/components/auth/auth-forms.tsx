"use client";

import { useState } from "react";
import { MailCheck } from "lucide-react";
import { forgotPasswordAction, setNewPasswordAction, signUpAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { FormAlert } from "@/components/forms/form-alert";
import { useActionForm } from "@/hooks/use-action-form";
import { forgotSchema, newPasswordSchema, signUpSchema } from "@/lib/validation/auth";
import { PasswordStrength } from "./password-strength";

type Errors = Record<string, { message?: string } | undefined>;

export function SignupForm({ next }: { next?: string }) {
  const [sent, setSent] = useState<string | null>(null);
  const { form, submit, pending, formError } = useActionForm({
    schema: signUpSchema,
    action: signUpAction,
    defaultValues: { fullName: "", email: "", password: "", confirm: "", next },
    onSuccess: ({ message }, values) => setSent(message ? `${message} We sent it to ${values.email}.` : "Check your inbox."),
  });
  const { register, watch } = form;
  const errors = form.formState.errors as Errors;

  if (sent) {
    return (
      <div className="surface rounded-3xl p-8 text-center">
        <MailCheck className="mx-auto size-10 text-gold-300" strokeWidth={1.25} aria-hidden="true" />
        <h2 className="mt-5 font-display text-2xl text-snow">One more step</h2>
        <p className="mt-3 text-frost" role="status">
          {sent}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <FormAlert>{formError}</FormAlert>
      <input type="hidden" {...register("next")} />
      <Field label="Your name" error={errors.fullName?.message}>
        {(a) => <Input {...a} {...register("fullName")} autoComplete="name" placeholder="Maya Lindqvist" />}
      </Field>
      <Field label="Email" error={errors.email?.message}>
        {(a) => <Input {...a} {...register("email")} type="email" autoComplete="email" autoCapitalize="none" placeholder="you@example.com" />}
      </Field>
      <Field label="Password" error={errors.password?.message} hint="At least 10 characters, with letters and a number.">
        {(a) => <Input {...a} {...register("password")} type="password" autoComplete="new-password" />}
      </Field>
      <PasswordStrength value={watch("password") ?? ""} />
      <Field label="Confirm password" error={errors.confirm?.message}>
        {(a) => <Input {...a} {...register("confirm")} type="password" autoComplete="new-password" />}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Create account
      </Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [message, setMessage] = useState<string | null>(null);
  const { form, submit, pending, formError } = useActionForm({
    schema: forgotSchema,
    action: forgotPasswordAction,
    defaultValues: { identifier: "" },
    onSuccess: ({ message }) => setMessage(message ?? "Check your inbox."),
  });
  const errors = form.formState.errors as Errors;

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <FormAlert>{formError}</FormAlert>
      <FormAlert tone="success">{message}</FormAlert>
      <Field label="Email or username" error={errors.identifier?.message}>
        {(a) => <Input {...a} {...form.register("identifier")} autoComplete="username" autoCapitalize="none" spellCheck={false} />}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending} disabled={Boolean(message)}>
        Send reset link
      </Button>
    </form>
  );
}

export function NewPasswordForm({ next, submitLabel = "Save new password" }: { next?: string; submitLabel?: string }) {
  const { form, submit, pending, formError } = useActionForm({
    schema: newPasswordSchema,
    action: setNewPasswordAction,
    defaultValues: { password: "", confirm: "", next },
  });
  const errors = form.formState.errors as Errors;
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <FormAlert>{formError}</FormAlert>
      <input type="hidden" {...form.register("next")} />
      <Field label="New password" error={errors.password?.message} hint="At least 10 characters, with letters and a number.">
        {(a) => <Input {...a} {...form.register("password")} type="password" autoComplete="new-password" />}
      </Field>
      <PasswordStrength value={form.watch("password") ?? ""} />
      <Field label="Confirm new password" error={errors.confirm?.message}>
        {(a) => <Input {...a} {...form.register("confirm")} type="password" autoComplete="new-password" />}
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        {submitLabel}
      </Button>
    </form>
  );
}
