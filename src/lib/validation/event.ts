import { z } from "zod";
import { CURRENCY_CODES } from "@/lib/format";
import { emailSchema, nameSchema } from "./common";

const optionalEmail = z.union([emailSchema, z.literal("")]).optional();

export const participantInputSchema = z.object({
  key: z.string().min(1).max(40),
  name: nameSchema,
  email: optionalEmail,
});

export const eventDetailsSchema = z
  .object({
    name: z.string().trim().min(2, "Give your exchange a name.").max(120),
    organizerName: nameSchema,
    exchangeAt: z
      .string()
      .min(1, "Pick the exchange date.")
      .refine((v) => !Number.isNaN(Date.parse(v)), "Pick a valid date.")
      .refine((v) => Date.parse(v) > Date.now() - 86_400_000, "The exchange date must be in the future."),
    timezone: z.string().max(64),
    currency: z.enum(CURRENCY_CODES),
    budgetMin: z.number({ error: "Enter an amount." }).min(0, "Can't be negative.").max(1_000_000),
    budgetMax: z.number({ error: "Enter an amount." }).positive("Set a maximum budget.").max(1_000_000),
    description: z.string().trim().max(2000).optional(),
    rules: z.string().trim().max(4000).optional(),
  })
  .refine((v) => v.budgetMax >= v.budgetMin, { path: ["budgetMax"], message: "Maximum must be at least the minimum." });

export const createEventSchema = z
  .object({
    details: eventDetailsSchema,
    organizerParticipates: z.boolean(),
    registrationOpen: z.boolean(),
    sendInvites: z.boolean(),
    participants: z.array(participantInputSchema).max(199, "An exchange can have at most 200 people."),
    exclusions: z.array(z.tuple([z.string(), z.string()])).max(500),
  })
  .superRefine((v, ctx) => {
    const emails = new Map<string, number>();
    v.participants.forEach((p, i) => {
      if (!p.email) return;
      if (emails.has(p.email)) {
        ctx.addIssue({ code: "custom", path: ["participants", i, "email"], message: "This email is already in the list." });
      }
      emails.set(p.email, i);
    });
    const keys = new Set(v.participants.map((p) => p.key));
    if (v.organizerParticipates) keys.add("organizer");
    v.exclusions.forEach(([a, b], i) => {
      if (a === b || !keys.has(a) || !keys.has(b)) {
        ctx.addIssue({ code: "custom", path: ["exclusions", i], message: "Pick two different people." });
      }
    });
  });

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type EventDetailsInput = z.infer<typeof eventDetailsSchema>;

export const addParticipantSchema = z.object({
  eventId: z.string().uuid(),
  name: nameSchema,
  email: optionalEmail,
  sendInvite: z.boolean().default(true),
});
