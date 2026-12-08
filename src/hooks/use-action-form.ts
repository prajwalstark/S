"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useState, useTransition } from "react";
import { useForm, type DefaultValues, type FieldValues, type Path, type Resolver } from "react-hook-form";
import type { z } from "zod";

export type ClientActionResult<T = unknown> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * React Hook Form + Zod on the client, with the same schema re-validated by the
 * server action. Server field errors are mapped back onto the form.
 */
export function useActionForm<S extends z.ZodType<FieldValues, FieldValues>, R = unknown>({
  schema,
  action,
  defaultValues,
  onSuccess,
}: {
  schema: S;
  action: (values: z.input<S>) => Promise<ClientActionResult<R> | undefined | void>;
  defaultValues?: DefaultValues<z.input<S>>;
  onSuccess?: (result: { data: R; message?: string }, values: z.input<S>) => void;
}) {
  const form = useForm<z.input<S>, unknown, z.output<S>>({
    resolver: zodResolver(schema as never) as unknown as Resolver<z.input<S>, unknown, z.output<S>>,
    defaultValues,
    mode: "onTouched",
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = form.handleSubmit((values) => {
    setFormError(null);
    return new Promise<void>((resolve) => {
      startTransition(async () => {
        try {
          const result = await action(values as z.input<S>);
          if (!result) return; // redirected
          if (result.ok) {
            onSuccess?.({ data: result.data, message: result.message }, values as z.input<S>);
          } else {
            setFormError(result.error);
            for (const [name, message] of Object.entries(result.fieldErrors ?? {})) {
              form.setError(name as Path<z.input<S>>, { type: "server", message });
            }
          }
        } finally {
          resolve();
        }
      });
    });
  });

  return { form, submit, pending, formError, setFormError };
}
