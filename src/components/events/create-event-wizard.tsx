"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useFieldArray, useWatch } from "react-hook-form";
import { ArrowLeft, ArrowRight, Check, ClipboardList, Plus, Trash2, UserPlus, Users } from "lucide-react";
import { createEventAction } from "@/app/(app)/events/actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { Avatar } from "@/components/ui/avatar";
import { FormAlert } from "@/components/forms/form-alert";
import { useActionForm } from "@/hooks/use-action-form";
import { CURRENCIES, formatBudget, formatDate } from "@/lib/format";
import { browserTimeZone, supportedTimeZones, zonedLocalToIso } from "@/lib/datetime";
import { createEventSchema, type CreateEventInput } from "@/lib/validation/event";
import { cn } from "@/lib/cn";
import successBurst from "./success-burst.json";

const Lottie = dynamic(() => import("lottie-react"), { ssr: false });

const STEPS = ["Details", "People", "Exclusions", "Review"] as const;
type Errors = Record<string, unknown>;

let keySeq = 0;
const newKey = () => `p${Date.now().toString(36)}${(keySeq++).toString(36)}`;

function errorAt(errors: Errors, path: string): string | undefined {
  const node = path.split(".").reduce<unknown>((acc, k) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[k] : undefined), errors);
  return node && typeof node === "object" && "message" in node ? String((node as { message?: string }).message ?? "") || undefined : undefined;
}

export function CreateEventWizard({ organizerName, defaultTimeZone, defaultDate }: { organizerName: string; defaultTimeZone: string; defaultDate: string }) {
  const [step, setStep] = useState(0);
  const [created, setCreated] = useState<{ eventId: string; inviteMessage: string | null } | null>(null);
  const timeZones = useMemo(() => supportedTimeZones(), []);

  const { form, submit, pending, formError } = useActionForm({
    schema: createEventSchema,
    action: (v: CreateEventInput) =>
      createEventAction({ ...v, details: { ...v.details, exchangeAt: zonedLocalToIso(v.details.exchangeAt, v.details.timezone) } }),
    defaultValues: {
      details: {
        name: "",
        organizerName,
        exchangeAt: defaultDate,
        timezone: defaultTimeZone,
        currency: "USD",
        budgetMin: 20,
        budgetMax: 50,
        description: "",
        rules: "",
      },
      organizerParticipates: true,
      registrationOpen: true,
      sendInvites: true,
      participants: [
        { key: newKey(), name: "", email: "" },
        { key: newKey(), name: "", email: "" },
      ],
      exclusions: [],
    },
    onSuccess: ({ data }) => {
      setCreated(data);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
  });

  const { register, control, trigger, setValue, formState } = form;

  // Default to the organizer's own time zone (only known in the browser).
  useEffect(() => {
    if (form.getValues("details.timezone") === defaultTimeZone) setValue("details.timezone", browserTimeZone());
  }, [form, defaultTimeZone, setValue]);
  const errors = formState.errors as Errors;
  const participants = useFieldArray({ control, name: "participants" });
  const exclusions = useFieldArray({ control, name: "exclusions" as never });
  const values = useWatch({ control });
  const people = [
    ...(values.organizerParticipates ? [{ key: "organizer", name: `${values.details?.organizerName || "You"} (you)` }] : []),
    ...(values.participants ?? []).filter((p) => p?.name?.trim()).map((p) => ({ key: p!.key!, name: p!.name! })),
  ];
  const [bulk, setBulk] = useState("");

  const next = async () => {
    const fields = step === 0 ? (["details"] as const) : step === 1 ? (["participants"] as const) : (["exclusions"] as const);
    if (step === 1) {
      // drop empty trailing rows before validating
      const rows = form.getValues("participants");
      const kept = rows.filter((r) => r.name.trim() || r.email?.trim());
      if (kept.length !== rows.length) setValue("participants", kept, { shouldValidate: false });
    }
    const valid = await trigger(fields as never);
    if (valid) setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const addBulk = () => {
    const lines = bulk.split(/\n|;/).map((l) => l.trim()).filter(Boolean);
    const rows = lines.map((line) => {
      const email = /<?([^\s<>]+@[^\s<>]+)>?/.exec(line)?.[1] ?? "";
      const name = line.replace(/<?[^\s<>]+@[^\s<>]+>?/, "").replace(/[,\t]+/g, " ").trim() || email.split("@")[0];
      return { key: newKey(), name: name.slice(0, 80), email: email.toLowerCase() };
    });
    const existing = form.getValues("participants").filter((r) => r.name.trim() || r.email?.trim());
    setValue("participants", [...existing, ...rows], { shouldValidate: true });
    setBulk("");
  };

  if (created) return <Success {...created} />;

  const totalPeople = people.length;

  return (
    <form onSubmit={(e) => (step === STEPS.length - 1 ? submit(e) : (e.preventDefault(), next()))} noValidate className="grid gap-10 lg:grid-cols-[16rem_1fr]">
      {/* Stepper */}
      <ol className="flex gap-2 overflow-x-auto lg:flex-col lg:gap-1" aria-label="Steps">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              onClick={() => i < step && setStep(i)}
              disabled={i > step}
              aria-current={i === step ? "step" : undefined}
              className={cn(
                "flex w-full items-center gap-3 whitespace-nowrap rounded-full px-3 py-2.5 text-left text-sm transition-colors lg:rounded-2xl",
                i === step ? "bg-white/[0.07] text-snow" : i < step ? "text-frost hover:bg-white/[0.04]" : "text-dusk",
              )}
            >
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-full border font-mono text-xs",
                  i < step ? "border-gold-400 bg-gold-400 text-midnight-950" : i === step ? "border-gold-300 text-gold-200" : "border-white/15",
                )}
              >
                {i < step ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
              </span>
              {label}
            </button>
          </li>
        ))}
      </ol>

      <div className="surface-raised rounded-[2rem] p-6 sm:p-10">
        <FormAlert className="mb-6">{formError}</FormAlert>

        {step === 0 && (
          <fieldset className="space-y-6">
            <legend className="mb-2">
              <span className="eyebrow">Step 1</span>
              <span className="mt-2 block font-display text-3xl text-snow">The details</span>
            </legend>
            <Field label="Exchange name" error={errorAt(errors, "details.name")}>
              {(a) => <Input {...a} {...register("details.name")} placeholder="Lindqvist Family Christmas" autoFocus />}
            </Field>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field label="Organizer name" error={errorAt(errors, "details.organizerName")}>
                {(a) => <Input {...a} {...register("details.organizerName")} autoComplete="name" />}
              </Field>
              <Field label="Exchange date & time" error={errorAt(errors, "details.exchangeAt")}>
                {(a) => <Input {...a} {...register("details.exchangeAt")} type="datetime-local" />}
              </Field>
            </div>
            <div className="grid gap-6 sm:grid-cols-3">
              <Field label="Currency" error={errorAt(errors, "details.currency")}>
                {(a) => (
                  <Select {...a} {...register("details.currency")}>
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} — {c.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Budget from" error={errorAt(errors, "details.budgetMin")}>
                {(a) => <Input {...a} {...register("details.budgetMin", { valueAsNumber: true })} type="number" min={0} step="1" inputMode="decimal" />}
              </Field>
              <Field label="Budget up to" error={errorAt(errors, "details.budgetMax")}>
                {(a) => <Input {...a} {...register("details.budgetMax", { valueAsNumber: true })} type="number" min={1} step="1" inputMode="decimal" />}
              </Field>
            </div>
            <Field label="Time zone" hint="Used for the countdown and reminders." error={errorAt(errors, "details.timezone")}>
              {(a) => (
                <Select {...a} {...register("details.timezone")}>
                  {timeZones.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz.replaceAll("_", " ")}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="A note for everyone" optional error={errorAt(errors, "details.description")}>
              {(a) => <Textarea {...a} {...register("details.description")} placeholder="We'll open gifts after dinner on Christmas Eve ✨" />}
            </Field>
            <Field label="House rules" optional hint="Anything people should know — handmade welcome, no gift cards…" error={errorAt(errors, "details.rules")}>
              {(a) => <Textarea {...a} {...register("details.rules")} />}
            </Field>
          </fieldset>
        )}

        {step === 1 && (
          <fieldset className="space-y-6">
            <legend className="mb-2">
              <span className="eyebrow">Step 2</span>
              <span className="mt-2 block font-display text-3xl text-snow">Who&apos;s in?</span>
            </legend>
            <Switch
              checked={Boolean(values.organizerParticipates)}
              onChange={(v) => setValue("organizerParticipates", v)}
              label="I'm taking part too"
              description="Turn off if you're only organizing."
            />
            <div className="space-y-3">
              {participants.fields.map((field, i) => (
                <div key={field.id} className="grid grid-cols-[1fr_auto] gap-3 sm:grid-cols-[1fr_1.2fr_auto]">
                  <div>
                    <label htmlFor={`p-name-${i}`} className="sr-only">
                      Name {i + 1}
                    </label>
                    <Input id={`p-name-${i}`} {...register(`participants.${i}.name`)} placeholder="Name" aria-invalid={errorAt(errors, `participants.${i}.name`) ? true : undefined} />
                    {errorAt(errors, `participants.${i}.name`) && <p className="mt-1 text-xs text-crimson-300">{errorAt(errors, `participants.${i}.name`)}</p>}
                  </div>
                  <div className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto">
                    <label htmlFor={`p-email-${i}`} className="sr-only">
                      Email {i + 1}
                    </label>
                    <Input
                      id={`p-email-${i}`}
                      {...register(`participants.${i}.email`)}
                      type="email"
                      placeholder="Email (for their invitation)"
                      aria-invalid={errorAt(errors, `participants.${i}.email`) ? true : undefined}
                    />
                    {errorAt(errors, `participants.${i}.email`) && <p className="mt-1 text-xs text-crimson-300">{errorAt(errors, `participants.${i}.email`)}</p>}
                  </div>
                  <Button type="button" variant="ghost" size="md" className="px-3" aria-label={`Remove person ${i + 1}`} onClick={() => participants.remove(i)}>
                    <Trash2 className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              <Button type="button" variant="secondary" onClick={() => participants.append({ key: newKey(), name: "", email: "" })}>
                <UserPlus className="size-4" aria-hidden="true" />
                Add a person
              </Button>
            </div>
            <details className="rounded-2xl border border-white/[0.07] bg-midnight-950/30 p-4">
              <summary className="flex cursor-pointer items-center gap-2 text-sm text-frost">
                <ClipboardList className="size-4 text-gold-300" aria-hidden="true" />
                Paste a list
              </summary>
              <p className="mt-3 text-[0.8125rem] text-mist">One person per line, e.g. “Maya maya@example.com”.</p>
              <Textarea value={bulk} onChange={(e) => setBulk(e.target.value)} className="mt-3 min-h-24" aria-label="Paste a list of people" />
              <Button type="button" size="sm" className="mt-3" onClick={addBulk} disabled={!bulk.trim()}>
                Add these people
              </Button>
            </details>
            <p className={cn("flex items-center gap-2 text-sm", totalPeople >= 3 ? "text-evergreen-400" : "text-mist")} role="status">
              <Users className="size-4" aria-hidden="true" />
              {totalPeople} {totalPeople === 1 ? "person" : "people"} so far
              {totalPeople < 3 && " — you'll need at least 3 to draw names (more can join with your share link)."}
            </p>
          </fieldset>
        )}

        {step === 2 && (
          <fieldset className="space-y-6">
            <legend className="mb-2">
              <span className="eyebrow">Step 3</span>
              <span className="mt-2 block font-display text-3xl text-snow">Any exclusions?</span>
              <span className="mt-2 block text-sm text-mist">Keep partners or housemates from drawing each other. Totally optional.</span>
            </legend>
            {people.length < 2 ? (
              <FormAlert tone="info">Add at least two named people to set exclusions.</FormAlert>
            ) : (
              <>
                {exclusions.fields.map((field, i) => (
                  <div key={field.id} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-3">
                    <Select aria-label={`Exclusion ${i + 1}, first person`} {...register(`exclusions.${i}.0` as const)}>
                      {people.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                    <span className="text-xs uppercase tracking-widest text-dusk">and</span>
                    <Select aria-label={`Exclusion ${i + 1}, second person`} {...register(`exclusions.${i}.1` as const)}>
                      {people.map((p) => (
                        <option key={p.key} value={p.key}>
                          {p.name}
                        </option>
                      ))}
                    </Select>
                    <Button type="button" variant="ghost" className="px-3" aria-label={`Remove exclusion ${i + 1}`} onClick={() => exclusions.remove(i)}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                    {errorAt(errors, `exclusions.${i}`) && <p className="col-span-4 text-xs text-crimson-300">{errorAt(errors, `exclusions.${i}`)}</p>}
                  </div>
                ))}
                <Button type="button" variant="secondary" onClick={() => exclusions.append([people[0].key, people[1].key] as never)}>
                  <Plus className="size-4" aria-hidden="true" />
                  Add an exclusion
                </Button>
              </>
            )}
          </fieldset>
        )}

        {step === 3 && (
          <fieldset className="space-y-8">
            <legend className="mb-2">
              <span className="eyebrow">Step 4</span>
              <span className="mt-2 block font-display text-3xl text-snow">Ready to sparkle?</span>
            </legend>
            <dl className="grid gap-4 rounded-2xl border border-white/[0.07] bg-midnight-950/30 p-5 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-mist">Exchange</dt>
                <dd className="mt-1 text-snow">{values.details?.name}</dd>
              </div>
              <div>
                <dt className="text-mist">Date</dt>
                <dd className="mt-1 text-snow">
                  {values.details?.exchangeAt && values.details?.timezone
                    ? formatDate(zonedLocalToIso(values.details.exchangeAt, values.details.timezone), { dateStyle: "full", timeStyle: "short" }, values.details.timezone)
                    : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-mist">Budget</dt>
                <dd className="mt-1 text-snow">{formatBudget(Number(values.details?.budgetMin) || 0, Number(values.details?.budgetMax) || 0, values.details?.currency ?? "USD")}</dd>
              </div>
              <div>
                <dt className="text-mist">Exclusions</dt>
                <dd className="mt-1 text-snow">{values.exclusions?.length || "None"}</dd>
              </div>
            </dl>
            <div>
              <p className="mb-3 text-sm text-mist">{people.length} people</p>
              <ul className="flex flex-wrap gap-2">
                {people.map((p) => (
                  <li key={p.key} className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] py-1 pl-1 pr-3 text-sm text-snow">
                    <Avatar name={p.name} size="sm" className="size-7" />
                    {p.name}
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-5">
              <Switch
                checked={Boolean(values.sendInvites)}
                onChange={(v) => setValue("sendInvites", v)}
                label="Email invitations now"
                description="Everyone with an email gets a personal, private link."
              />
              <Switch
                checked={Boolean(values.registrationOpen)}
                onChange={(v) => setValue("registrationOpen", v)}
                label="Allow joining with a share link"
                description="Anyone with the link can add themselves until you draw names."
              />
            </div>
          </fieldset>
        )}

        <div className="mt-10 flex items-center justify-between gap-3 border-t border-white/[0.06] pt-6">
          {step > 0 ? (
            <Button type="button" variant="ghost" onClick={() => setStep((s) => s - 1)}>
              <ArrowLeft className="size-4" aria-hidden="true" />
              Back
            </Button>
          ) : (
            <ButtonLink href="/dashboard" variant="ghost">
              Cancel
            </ButtonLink>
          )}
          <Button type="submit" loading={pending} variant={step === STEPS.length - 1 ? "festive" : "primary"}>
            {step === STEPS.length - 1 ? "Create the exchange" : "Continue"}
            {step < STEPS.length - 1 && <ArrowRight className="size-4" aria-hidden="true" />}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Success({ eventId, inviteMessage }: { eventId: string; inviteMessage: string | null }) {
  return (
    <div className="surface-raised relative mx-auto max-w-xl overflow-hidden rounded-[2rem] p-10 text-center [animation:dialog-in_0.8s_var(--ease-cinematic)_both]">
      <div className="mx-auto size-48" aria-hidden="true">
        <Lottie animationData={successBurst} loop={false} />
      </div>
      <p className="eyebrow mt-2">Exchange created</p>
      <h2 className="mt-4 font-display text-4xl text-snow">
        Let the <em className="text-gold-sheen italic">magic</em> begin.
      </h2>
      <p className="mt-4 text-frost">Invite more people, set exclusions and draw names whenever you&apos;re ready.</p>
      {inviteMessage && (
        <p className="mt-4 text-sm text-mist" role="status">
          {inviteMessage}
        </p>
      )}
      <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
        <ButtonLink href={`/events/${eventId}`}>Open your exchange</ButtonLink>
        <Link href="/dashboard" className="inline-flex h-11 items-center justify-center px-4 text-sm text-mist hover:text-snow">
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
