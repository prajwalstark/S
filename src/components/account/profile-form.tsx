"use client";

import { toast } from "sonner";
import { updateProfileAction } from "@/app/(app)/account/actions";
import { FormAlert } from "@/components/forms/form-alert";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useActionForm } from "@/hooks/use-action-form";
import { profileSchema } from "@/lib/validation/account";

export function ProfileForm({ fullName, bio }: { fullName: string; bio: string }) {
  const { form, submit, pending, formError } = useActionForm({
    schema: profileSchema,
    action: updateProfileAction,
    defaultValues: { fullName, bio },
    onSuccess: ({ message }) => {
      toast.success(message ?? "Saved.");
      form.reset(form.getValues());
    },
  });
  const errors = form.formState.errors;

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormAlert>{formError}</FormAlert>
      <Field label="Full name" error={errors.fullName?.message}>
        {(a) => <Input {...a} {...form.register("fullName")} autoComplete="name" />}
      </Field>
      <Field label="A little about you" optional error={errors.bio?.message}>
        {(a) => <Textarea {...a} {...form.register("bio")} maxLength={280} placeholder="Tea over coffee. Always cold. Learning the cello." />}
      </Field>
      <Button type="submit" loading={pending} disabled={!form.formState.isDirty}>
        Save profile
      </Button>
    </form>
  );
}
