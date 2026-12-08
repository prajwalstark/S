"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Check, Copy, RefreshCw } from "lucide-react";
import { createAccountAction, resetPasswordAction, updateAccountAction } from "@/app/admin/_actions/accounts";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { useActionForm } from "@/hooks/use-action-form";
import { ACCOUNT_TYPE_LABEL, createAccountSchema, generateTempPassword, resetPasswordSchema, updateAccountSchema, type AccountType } from "@/lib/validation/admin";
import type { AdminAccount } from "@/server/admin-data";

type Errors = Record<string, { message?: string } | undefined>;

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  return {
    copied,
    copy: async (key: string, text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        setCopied(key);
        setTimeout(() => setCopied(null), 1600);
      } catch {
        toast.error("Couldn't copy — select the text instead.");
      }
    },
  };
}

/** Shown once, from the admin's own form state: the server never returns passwords. */
function CredentialsCard({ username, password, onDone }: { username: string; password: string; onDone: () => void }) {
  const { copied, copy } = useCopy();
  const login = typeof window !== "undefined" ? `${window.location.origin}/login?mode=guest` : "/login";
  const all = `Sign in at ${login}\nUsername: ${username}\nTemporary password: ${password}\nYou'll be asked to choose your own password.`;
  return (
    <div className="space-y-5">
      <FormAlert tone="success">Account created. Share these details privately — the temporary password won&apos;t be shown again.</FormAlert>
      <dl className="space-y-3 rounded-2xl border border-gold-400/25 bg-gold-400/[0.05] p-4 font-mono text-sm">
        {[
          ["Username", username],
          ["Temporary password", password],
        ].map(([k, v]) => (
          <div key={k} className="flex items-center justify-between gap-3">
            <div>
              <dt className="font-sans text-xs text-mist">{k}</dt>
              <dd className="text-snow">{v}</dd>
            </div>
            <button type="button" onClick={() => copy(k, v)} className="grid size-8 place-items-center rounded-full text-mist hover:bg-white/[0.06] hover:text-snow" aria-label={`Copy ${k}`}>
              {copied === k ? <Check className="size-4 text-evergreen-400" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
            </button>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => copy("all", all)}>
          {copied === "all" ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />} Copy sign-in instructions
        </Button>
        <Button onClick={onDone}>Done</Button>
      </div>
    </div>
  );
}

function PasswordField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  return (
    <Field label="Temporary password" hint="At least 10 characters with letters and a number. They must change it at first sign-in." error={error}>
      {(a) => (
        <div className="flex gap-2">
          <Input {...a} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="new-password" spellCheck={false} className="font-mono" />
          <Button type="button" variant="secondary" onClick={() => onChange(generateTempPassword())} aria-label="Generate a temporary password" className="shrink-0 px-4">
            <RefreshCw className="size-4" aria-hidden="true" /> Generate
          </Button>
        </div>
      )}
    </Field>
  );
}

export function CreateAccountDialog({
  defaultType,
  events,
  onClose,
  onCreated,
}: {
  defaultType: AccountType;
  events: { id: string; name: string }[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null);
  const { form, submit, pending, formError } = useActionForm({
    schema: createAccountSchema,
    action: createAccountAction,
    defaultValues: { fullName: "", username: "", email: "", tempPassword: generateTempPassword(), accountType: defaultType, eventId: "", status: "active" as const },
    onSuccess: ({ data, message }) => {
      toast.success(message ?? "Account created.");
      setCreated({ username: data?.username ?? form.getValues("username"), password: form.getValues("tempPassword") });
      onCreated();
    },
  });
  const { register, watch, setValue } = form;
  const errors = form.formState.errors as Errors;
  const type = watch("accountType");

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={created ? "Account ready" : "Create an account"}
      description={created ? undefined : "Accounts are created on the server with the authentication provider — passwords are hashed and never stored or shown again."}
      footer={
        created ? undefined : (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button loading={pending} onClick={() => submit()}>
              Create account
            </Button>
          </>
        )
      }
    >
      {created ? (
        <CredentialsCard username={created.username} password={created.password} onDone={onClose} />
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormAlert>{formError}</FormAlert>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Full name" error={errors.fullName?.message}>
              {(a) => <Input {...a} {...register("fullName")} autoFocus />}
            </Field>
            <Field label="Username" hint="Used to sign in (guests)." error={errors.username?.message}>
              {(a) => <Input {...a} {...register("username")} autoCapitalize="none" spellCheck={false} placeholder="aunt.mary" />}
            </Field>
          </div>
          <Field label="Email" optional={type === "guest"} hint={type === "guest" ? "Optional for guests — they sign in with their username." : undefined} error={errors.email?.message}>
            {(a) => <Input {...a} {...register("email")} type="email" autoComplete="off" />}
          </Field>
          <PasswordField value={watch("tempPassword")} onChange={(v) => setValue("tempPassword", v, { shouldValidate: true })} error={errors.tempPassword?.message} />
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Account type" error={errors.accountType?.message}>
              {(a) => (
                <Select {...a} {...register("accountType")}>
                  {(["guest", "participant", "admin"] as const).map((t) => (
                    <option key={t} value={t}>
                      {ACCOUNT_TYPE_LABEL[t]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Status">
              {(a) => (
                <Select {...a} {...register("status")}>
                  <option value="active">Active</option>
                  <option value="deactivated">Deactivated</option>
                </Select>
              )}
            </Field>
            <Field label="Assign to exchange" optional error={errors.eventId?.message}>
              {(a) => (
                <Select {...a} {...register("eventId")}>
                  <option value="">None</option>
                  {events.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
          {type === "admin" && <FormAlert tone="info">Administrators can see every assignment. Ask them to turn on two-factor authentication in Settings after signing in.</FormAlert>}
        </form>
      )}
    </Dialog>
  );
}

export function EditAccountDialog({ account, onClose, onSaved }: { account: AdminAccount; onClose: () => void; onSaved: () => void }) {
  const guestLogin = account.email?.endsWith(".invalid") ?? false;
  const { form, submit, pending, formError } = useActionForm({
    schema: updateAccountSchema,
    action: updateAccountAction,
    defaultValues: { userId: account.id, fullName: account.full_name, username: account.username ?? "", email: guestLogin ? "" : (account.email ?? ""), reason: "" },
    onSuccess: ({ message }) => {
      toast.success(message ?? "Saved.");
      onSaved();
    },
  });
  const errors = form.formState.errors as Errors;
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Edit ${account.full_name}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={pending} onClick={() => submit()}>
            Save changes
          </Button>
        </>
      }
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        <FormAlert>{formError}</FormAlert>
        <Field label="Full name" error={errors.fullName?.message}>
          {(a) => <Input {...a} {...form.register("fullName")} />}
        </Field>
        <Field label="Username" optional={!guestLogin && account.role !== "guest"} error={errors.username?.message}>
          {(a) => <Input {...a} {...form.register("username")} autoCapitalize="none" spellCheck={false} />}
        </Field>
        <Field label="Email" optional hint={guestLogin ? "This guest signs in with their username. Adding an email also lets them recover their password." : undefined} error={errors.email?.message}>
          {(a) => <Input {...a} {...form.register("email")} type="email" autoComplete="off" />}
        </Field>
        <Field label="Reason" optional hint="Recorded in the audit log.">
          {(a) => <Textarea {...a} {...form.register("reason")} rows={2} />}
        </Field>
      </form>
    </Dialog>
  );
}

export function ResetPasswordDialog({ account, onClose }: { account: AdminAccount; onClose: () => void }) {
  const [done, setDone] = useState<string | null>(null);
  const { form, submit, pending, formError } = useActionForm({
    schema: resetPasswordSchema,
    action: resetPasswordAction,
    defaultValues: { userId: account.id, tempPassword: generateTempPassword(), reason: "" },
    onSuccess: ({ message }) => {
      toast.success(message ?? "Password reset.");
      setDone(form.getValues("tempPassword"));
    },
  });
  const errors = form.formState.errors as Errors;
  return (
    <Dialog
      open
      onClose={onClose}
      title={done ? "Temporary password set" : `Reset ${account.full_name}'s password`}
      description={done ? undefined : "Their current password stops working immediately. Existing passwords are never visible — you can only set a new temporary one."}
      footer={
        done ? undefined : (
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="danger" loading={pending} onClick={() => submit()}>
              Set temporary password
            </Button>
          </>
        )
      }
    >
      {done ? (
        <CredentialsCard username={account.username ?? account.email ?? "—"} password={done} onDone={onClose} />
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <FormAlert>{formError}</FormAlert>
          <PasswordField value={form.watch("tempPassword")} onChange={(v) => form.setValue("tempPassword", v, { shouldValidate: true })} error={errors.tempPassword?.message} />
          <Field label="Reason" optional hint="Recorded in the audit log (the password never is).">
            {(a) => <Textarea {...a} {...form.register("reason")} rows={2} />}
          </Field>
        </form>
      )}
    </Dialog>
  );
}
