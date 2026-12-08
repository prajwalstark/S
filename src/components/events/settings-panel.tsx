"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Archive, BellRing, CheckCircle2, PencilLine, RotateCcw, Trash2 } from "lucide-react";
import {
  deleteEventAction,
  sendReminderAction,
  setEventStatusAction,
  setRegistrationOpenAction,
  updateEventDetailsAction,
} from "@/app/(app)/events/actions";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { FormAlert } from "@/components/forms/form-alert";
import { useActionForm } from "@/hooks/use-action-form";
import { isoToZonedLocal, supportedTimeZones, zonedLocalToIso } from "@/lib/datetime";
import { CURRENCIES, type CurrencyCode } from "@/lib/format";
import type { EventRow } from "@/lib/types";
import { eventDetailsSchema, type EventDetailsInput } from "@/lib/validation/event";

type Errors = Record<string, { message?: string } | undefined>;

export function SettingsPanel({ event, isAdmin }: { event: EventRow; isAdmin: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<"archive" | "delete" | null>(null);
  const archived = event.status === "archived";

  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>, after?: () => void) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        if (res.message) toast.success(res.message);
        after?.();
        router.refresh();
      } else toast.error(res.error);
    });

  return (
    <Card>
      <CardHeader eyebrow="Organizer controls" title="Settings" />
      <div className="space-y-6">
        {!archived && (
          <Switch
            checked={event.registration_open}
            disabled={pending || event.status !== "planning"}
            onChange={(v) => run(() => setRegistrationOpenAction(event.id, v))}
            label="Registration open"
            description={event.status === "planning" ? "Allow people to join with the share link." : "Closed automatically once names are drawn."}
          />
        )}
        <div className="flex flex-wrap gap-2">
          {!archived && (
            <Button variant="secondary" size="sm" onClick={() => setEditing(true)}>
              <PencilLine className="size-4" aria-hidden="true" /> Edit details
            </Button>
          )}
          {!archived && (
            <Button variant="secondary" size="sm" loading={pending} onClick={() => run(() => sendReminderAction(event.id))}>
              <BellRing className="size-4" aria-hidden="true" /> Send a reminder
            </Button>
          )}
          {event.status === "drawn" && (
            <Button variant="secondary" size="sm" onClick={() => run(() => setEventStatusAction(event.id, "completed"))}>
              <CheckCircle2 className="size-4" aria-hidden="true" /> Mark complete
            </Button>
          )}
          {(event.status === "completed" || (archived && isAdmin)) && (
            <Button variant="ghost" size="sm" onClick={() => run(() => setEventStatusAction(event.id, "planning"))}>
              <RotateCcw className="size-4" aria-hidden="true" /> Reopen
            </Button>
          )}
          {!archived && (
            <Button variant="ghost" size="sm" onClick={() => setConfirm("archive")}>
              <Archive className="size-4" aria-hidden="true" /> Archive
            </Button>
          )}
          <Button variant="danger" size="sm" onClick={() => setConfirm("delete")}>
            <Trash2 className="size-4" aria-hidden="true" /> Delete
          </Button>
        </div>
      </div>

      <EditDetailsDialog open={editing} onClose={() => setEditing(false)} event={event} onSaved={() => router.refresh()} />

      <ConfirmDialog
        open={confirm === "archive"}
        onClose={() => setConfirm(null)}
        loading={pending}
        title="Archive this exchange?"
        description="It becomes read-only and moves to your archive. Wishlists stay private."
        confirmLabel="Archive"
        onConfirm={() => run(() => setEventStatusAction(event.id, "archived"), () => setConfirm(null))}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onClose={() => setConfirm(null)}
        loading={pending}
        tone="danger"
        title="Delete this exchange for everyone?"
        description="This permanently removes the exchange, its people and matches. This can't be undone."
        confirmText={event.name}
        confirmLabel="Delete forever"
        onConfirm={() =>
          run(
            () => deleteEventAction(event.id),
            () => {
              setConfirm(null);
              router.push("/dashboard");
            },
          )
        }
      />
    </Card>
  );
}

function EditDetailsDialog({ open, onClose, event, onSaved }: { open: boolean; onClose: () => void; event: EventRow; onSaved: () => void }) {
  const { form, submit, pending, formError } = useActionForm({
    schema: eventDetailsSchema,
    action: (v: EventDetailsInput) => updateEventDetailsAction(event.id, { ...v, exchangeAt: zonedLocalToIso(v.exchangeAt, v.timezone) }),
    defaultValues: {
      name: event.name,
      organizerName: event.organizer_name,
      exchangeAt: isoToZonedLocal(event.exchange_at, event.timezone),
      timezone: event.timezone,
      currency: event.currency as CurrencyCode,
      budgetMin: Number(event.budget_min),
      budgetMax: Number(event.budget_max),
      description: event.description ?? "",
      rules: event.rules ?? "",
    },
    onSuccess: ({ message }) => {
      toast.success(message ?? "Saved.");
      onSaved();
      onClose();
    },
  });
  const { register } = form;
  const errors = form.formState.errors as Errors;
  const zones = supportedTimeZones();

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Edit exchange details"
      size="lg"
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
      <form onSubmit={submit} className="space-y-5" noValidate>
        <FormAlert>{formError}</FormAlert>
        <Field label="Exchange name" error={errors.name?.message}>
          {(a) => <Input {...a} {...register("name")} />}
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Organizer name" error={errors.organizerName?.message}>
            {(a) => <Input {...a} {...register("organizerName")} />}
          </Field>
          <Field label="Date & time" error={errors.exchangeAt?.message}>
            {(a) => <Input {...a} {...register("exchangeAt")} type="datetime-local" />}
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label="Currency" error={errors.currency?.message}>
            {(a) => (
              <Select {...a} {...register("currency")}>
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="From" error={errors.budgetMin?.message}>
            {(a) => <Input {...a} {...register("budgetMin", { valueAsNumber: true })} type="number" min={0} />}
          </Field>
          <Field label="Up to" error={errors.budgetMax?.message}>
            {(a) => <Input {...a} {...register("budgetMax", { valueAsNumber: true })} type="number" min={1} />}
          </Field>
        </div>
        <Field label="Time zone" error={errors.timezone?.message}>
          {(a) => (
            <Select {...a} {...register("timezone")}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z.replaceAll("_", " ")}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Note for everyone" optional error={errors.description?.message}>
          {(a) => <Textarea {...a} {...register("description")} />}
        </Field>
        <Field label="House rules" optional error={errors.rules?.message}>
          {(a) => <Textarea {...a} {...register("rules")} />}
        </Field>
      </form>
    </Dialog>
  );
}
