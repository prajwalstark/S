import "server-only";

import { Resend } from "resend";
import { publicEnv } from "@/lib/env";
import { formatBudget, formatDate } from "@/lib/format";
import { serverEnv } from "./env";

let client: Resend | null | undefined;
function resend() {
  if (client === undefined) client = serverEnv.resendApiKey ? new Resend(serverEnv.resendApiKey) : null;
  return client;
}

export function isEmailConfigured() {
  return Boolean(serverEnv.resendApiKey);
}

/** Guest accounts may have placeholder addresses that must never be mailed. */
export function isDeliverable(email: string | null | undefined): email is string {
  return Boolean(email) && !email!.toLowerCase().endsWith(`@${serverEnv.guestEmailDomain}`);
}

export type OutgoingEmail = { to: string; subject: string; html: string; text: string; tag: string };

/** Sends up to 100 emails per batch. Returns per-message success in input order. */
export async function sendEmails(messages: OutgoingEmail[]): Promise<{ ok: boolean; error?: string }[]> {
  const api = resend();
  if (!api) return messages.map(() => ({ ok: false, error: "Email delivery is not configured." }));
  const results: { ok: boolean; error?: string }[] = [];
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const { error } = await api.batch.send(
        chunk.map((m) => ({
          from: serverEnv.emailFrom,
          to: [m.to],
          subject: m.subject,
          html: m.html,
          text: m.text,
          tags: [{ name: "category", value: m.tag }],
        })),
      );
      results.push(...chunk.map(() => (error ? { ok: false, error: error.message } : { ok: true })));
    } catch (e) {
      results.push(...chunk.map(() => ({ ok: false, error: e instanceof Error ? e.message : "Send failed" })));
    }
  }
  return results;
}

/* ───────────────────────────── Templates ───────────────────────────── */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

type EventSummary = { name: string; organizer_name: string; exchange_at: string; timezone: string; budget_min: number; budget_max: number; currency: string };

function layout({ preheader, eyebrow, title, body, cta, footer }: { preheader: string; eyebrow: string; title: string; body: string; cta?: { href: string; label: string }; footer?: string }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#060a18;">
<span style="display:none!important;opacity:0;color:transparent;max-height:0;overflow:hidden">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#060a18;padding:40px 16px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:linear-gradient(165deg,#142049 0%,#0c1533 60%,#071d15 120%);background-color:#0c1533;border:1px solid rgba(255,255,255,0.08);border-radius:28px;overflow:hidden;">
<tr><td style="padding:40px 40px 8px;text-align:center;">
<div style="font-size:30px;line-height:1;color:#e2bd73;">✦</div>
<p style="margin:18px 0 0;font:600 11px/1 ui-monospace,Menlo,monospace;letter-spacing:4px;text-transform:uppercase;color:#eed499;">${esc(eyebrow)}</p>
<h1 style="margin:18px 0 0;font:400 32px/1.15 Georgia,'Times New Roman',serif;color:#f8f5ef;">${title}</h1>
</td></tr>
<tr><td style="padding:16px 40px 8px;color:#cdd4e6;font-size:16px;line-height:1.65;text-align:center;">${body}</td></tr>
${
  cta
    ? `<tr><td align="center" style="padding:24px 40px 8px;"><a href="${esc(cta.href)}" style="display:inline-block;background:#e2bd73;background-image:linear-gradient(135deg,#f5e6bf,#e2bd73 45%,#c9a053);color:#03050d;text-decoration:none;font-weight:600;font-size:15px;padding:16px 32px;border-radius:999px;">${esc(cta.label)}</a></td></tr>
<tr><td style="padding:12px 40px 0;text-align:center;color:#5d6684;font-size:12px;word-break:break-all;">${esc(cta.href)}</td></tr>`
    : ""
}
<tr><td style="padding:32px 40px 40px;text-align:center;color:#5d6684;font-size:12px;line-height:1.6;">${footer ?? "Secret Santa — The Magic of Giving"}</td></tr>
</table>
</td></tr></table></body></html>`;
}

function eventFacts(e: EventSummary) {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:20px auto 0;border-collapse:separate;border-spacing:0;background:rgba(3,5,13,0.45);border:1px solid rgba(255,255,255,0.08);border-radius:18px;">
<tr><td style="padding:14px 20px;color:#929bb6;font-size:13px;">Exchange day</td><td style="padding:14px 20px;color:#f8f5ef;font-size:13px;text-align:right;">${esc(formatDate(e.exchange_at, { dateStyle: "full" }, e.timezone))}</td></tr>
<tr><td style="padding:0 20px 14px;color:#929bb6;font-size:13px;">Budget</td><td style="padding:0 20px 14px;color:#f8f5ef;font-size:13px;text-align:right;">${esc(formatBudget(e.budget_min, e.budget_max, e.currency))}</td></tr>
</table>`;
}

export function invitationEmail({ event, name, token }: { event: EventSummary; name: string; token: string }): Omit<OutgoingEmail, "to"> {
  const url = `${publicEnv.siteUrl}/invite/${token}`;
  return {
    tag: "invitation",
    subject: `${event.organizer_name} invited you to “${event.name}” 🎁`,
    html: layout({
      preheader: `Join ${event.name} — your Secret Santa is waiting.`,
      eyebrow: "You're invited",
      title: `${esc(name)}, a little magic <em style="color:#e2bd73;">is coming your way.</em>`,
      body: `<p style="margin:0;"><strong style="color:#f8f5ef;">${esc(event.organizer_name)}</strong> invited you to join the Secret Santa exchange <strong style="color:#f8f5ef;">${esc(event.name)}</strong>.</p>${eventFacts(event)}`,
      cta: { href: url, label: "Accept your invitation" },
      footer: "This personal link is only for you — please don't forward it. If you weren't expecting this, you can ignore it.",
    }),
    text: `${event.organizer_name} invited you to the Secret Santa exchange "${event.name}".\n\nExchange day: ${formatDate(event.exchange_at, { dateStyle: "full" }, event.timezone)}\nBudget: ${formatBudget(event.budget_min, event.budget_max, event.currency)}\n\nAccept your invitation: ${url}\n\nThis personal link is only for you.`,
  };
}

export function drawnEmail({ event, name, eventId }: { event: EventSummary; name: string; eventId: string }): Omit<OutgoingEmail, "to"> {
  const url = `${publicEnv.siteUrl}/events/${eventId}/reveal`;
  return {
    tag: "names-drawn",
    subject: `The names are drawn for “${event.name}” ✨`,
    html: layout({
      preheader: "Your Secret Santa surprise is waiting.",
      eyebrow: "Names drawn",
      title: `Your Secret Santa surprise <em style="color:#e2bd73;">is waiting…</em>`,
      body: `<p style="margin:0;">Hi ${esc(name)} — names have been drawn for <strong style="color:#f8f5ef;">${esc(event.name)}</strong>. Only you can see who you're gifting.</p>${eventFacts(event)}`,
      cta: { href: url, label: "Reveal my person" },
    }),
    text: `Hi ${name} — names have been drawn for "${event.name}". Reveal your person: ${url}`,
  };
}

export function assignmentUpdatedEmail({ event, name, eventId }: { event: EventSummary; name: string; eventId: string }): Omit<OutgoingEmail, "to"> {
  const url = `${publicEnv.siteUrl}/events/${eventId}/reveal`;
  return {
    tag: "assignment-updated",
    subject: `A little change of plans for “${event.name}” 🎁`,
    html: layout({
      preheader: "Your Secret Santa assignment was updated.",
      eyebrow: "Assignment updated",
      title: `A new surprise <em style="color:#e2bd73;">is waiting.</em>`,
      body: `<p style="margin:0;">Hi ${esc(name)} — the organizers updated the draw for <strong style="color:#f8f5ef;">${esc(event.name)}</strong>, and you have a new person to gift. Open the app to reveal who it is.</p>${eventFacts(event)}`,
      cta: { href: url, label: "Reveal my person" },
    }),
    text: `Hi ${name} — the draw for "${event.name}" was updated and you have a new person to gift. Reveal them: ${url}`,
  };
}

export function reminderEmail({ event, name, eventId, days }: { event: EventSummary; name: string; eventId: string; days: number }): Omit<OutgoingEmail, "to"> {
  const url = `${publicEnv.siteUrl}/events/${eventId}`;
  const when = days <= 1 ? "tomorrow" : `in ${days} days`;
  return {
    tag: "reminder",
    subject: `${event.name} is ${when} 🎄`,
    html: layout({
      preheader: `A gentle reminder: ${event.name} is ${when}.`,
      eyebrow: "A gentle reminder",
      title: `The exchange is <em style="color:#e2bd73;">${esc(when)}.</em>`,
      body: `<p style="margin:0;">Hi ${esc(name)} — just a little nudge that <strong style="color:#f8f5ef;">${esc(event.name)}</strong> is ${esc(when)}. Have you found the perfect gift yet?</p>${eventFacts(event)}`,
      cta: { href: url, label: "Open the exchange" },
    }),
    text: `Hi ${name} — "${event.name}" is ${when}. Open the exchange: ${url}`,
  };
}
