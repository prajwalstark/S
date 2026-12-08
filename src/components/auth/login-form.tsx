"use client";

import Link from "next/link";
import { useState } from "react";
import { AtSign, Mail } from "lucide-react";
import { signInAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { FormAlert } from "@/components/forms/form-alert";
import { useActionForm } from "@/hooks/use-action-form";
import { signInSchema } from "@/lib/validation/auth";
import { cn } from "@/lib/cn";

type Mode = "email" | "username";

export function LoginForm({ next, initialMode = "email", notice }: { next?: string; initialMode?: Mode; notice?: { tone: "error" | "success" | "info"; text: string } }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const { form, submit, pending, formError } = useActionForm({
    schema: signInSchema,
    action: signInAction,
    defaultValues: { mode: initialMode, identifier: "", password: "", next },
  });
  const { register, formState, setValue, clearErrors } = form;
  const errors = formState.errors as Partial<Record<"identifier" | "password", { message?: string }>>;

  const switchMode = (m: Mode) => {
    setMode(m);
    setValue("mode", m);
    setValue("identifier", "");
    clearErrors();
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div role="tablist" aria-label="Sign in with" className="grid grid-cols-2 gap-1 rounded-full border border-white/10 bg-midnight-950/60 p-1">
        {(
          [
            ["email", "Email", Mail],
            ["username", "Guest username", AtSign],
          ] as const
        ).map(([value, label, Icon]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={mode === value}
            onClick={() => switchMode(value)}
            className={cn(
              "flex h-10 items-center justify-center gap-2 rounded-full text-sm transition-colors duration-300",
              mode === value ? "bg-white/10 text-snow shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]" : "text-mist hover:text-snow",
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>

      {notice && <FormAlert tone={notice.tone}>{notice.text}</FormAlert>}
      <FormAlert>{formError}</FormAlert>

      <input type="hidden" {...register("mode")} />
      <input type="hidden" {...register("next")} />

      <Field label={mode === "email" ? "Email" : "Username"} error={errors.identifier?.message}>
        {(a11y) => (
          <Input
            {...a11y}
            {...register("identifier")}
            type={mode === "email" ? "email" : "text"}
            autoComplete={mode === "email" ? "email" : "username"}
            autoCapitalize="none"
            spellCheck={false}
            placeholder={mode === "email" ? "you@example.com" : "your.username"}
          />
        )}
      </Field>
      <Field
        label={
          <span className="flex items-center justify-between">
            Password
            <Link href="/forgot-password" className="text-[0.8125rem] font-normal text-gold-300 hover:underline">
              Forgot?
            </Link>
          </span>
        }
        error={errors.password?.message}
      >
        {(a11y) => <Input {...a11y} {...register("password")} type="password" autoComplete="current-password" />}
      </Field>

      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Sign in
      </Button>
      {mode === "username" && (
        <p className="text-center text-[0.8125rem] leading-relaxed text-mist">
          Guest accounts are created by your organizer. Use the username and temporary password they shared — you&apos;ll choose
          your own password next.
        </p>
      )}
    </form>
  );
}
