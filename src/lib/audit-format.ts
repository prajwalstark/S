import type { AuditLogRow } from "./types";

const LABELS: Record<string, string> = {
  "admin.login": "Administrator signed in",
  "admin.login_failed": "Failed administrator sign-in",
  "admin.login_denied": "Non-administrator tried the admin sign-in",
  "admin.login_throttled": "Admin sign-in rate-limited",
  "admin.mfa_failed": "Wrong two-factor code",
  "admin.mfa_enrolled": "Two-factor authentication enabled",
  "admin.mfa_removed": "Two-factor authenticator removed",
  "auth.password_changed": "Password changed",
  "auth.password_reset_requested": "Password reset requested",
  "account.created": "Account created",
  "account.updated": "Account details edited",
  "account.email_changed": "Account email changed",
  "account.password_reset": "Temporary password issued",
  "account.deactivated": "Account deactivated",
  "account.reactivated": "Account reactivated",
  "account.role_changed": "Account type changed",
  "account.deleted": "Account deleted",
  "event.created": "Exchange created",
  "event.updated": "Exchange details edited",
  "event.status_changed": "Exchange status changed",
  "event.deleted": "Exchange deleted",
  "event.drawn": "Names drawn",
  "event.redrawn": "Names redrawn",
  "event.draw_reset": "Draw reset",
  "event.reminder_sent": "Reminder emails sent",
  "participant.added": "Participant added",
  "participant.removed": "Participant removed",
  "participant.joined": "Participant joined",
  "participant.declined": "Participant declined",
  "invitation.accepted": "Invitation accepted",
  "invitation.declined": "Invitation declined",
  "assignment.changed": "Assignment changed",
  "assignment.regenerated": "Assignments regenerated",
  "assignment.override_published": "Staged overrides published",
  "assignment.override_discarded": "Staged overrides discarded",
  "assignment.locked": "Assignment locked",
  "assignment.unlocked": "Assignment unlocked",
  "assignment.revealed": "Recipient revealed",
  "assignment.generated": "Names drawn",
  "assignment.reset": "Draw reset",
  "exclusions.updated": "Exclusions updated",
};

export function auditLabel(action: string) {
  if (LABELS[action]) return LABELS[action];
  const [, verb = action] = action.split(".");
  return verb.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

export function auditTone(action: string): "red" | "gold" | "green" | "neutral" | "blue" {
  if (/failed|denied|throttled|deleted|deactivated|removed/.test(action)) return "red";
  if (action.startsWith("assignment.")) return "gold";
  if (/created|joined|accepted|reactivated|enrolled/.test(action)) return "green";
  if (action.startsWith("admin.")) return "blue";
  return "neutral";
}

/** A one-line, human summary of the most useful details (never secrets — none are stored). */
export function auditSummary(row: Pick<AuditLogRow, "action" | "details">) {
  const d = (row.details ?? {}) as Record<string, unknown>;
  const s = (v: unknown) => (typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : "");
  const parts: string[] = [];
  if (d.name) parts.push(s(d.name));
  if (d.identifier) parts.push(s(d.identifier));
  if (d.username) parts.push(`@${s(d.username)}`);
  if (d.type) parts.push(s(d.type));
  if (d.from !== undefined && d.to !== undefined && typeof d.from !== "object") parts.push(`${s(d.from) || "—"} → ${s(d.to) || "—"}`);
  if (Array.isArray(d.changes)) {
    const changes = d.changes as { giver?: string; previous?: string; new?: string }[];
    parts.push(changes.slice(0, 3).map((c) => `${c.giver ?? "?"}: ${c.previous ?? "—"} → ${c.new ?? "—"}`).join("; ") + (changes.length > 3 ? ` (+${changes.length - 3} more)` : ""));
    if (d.published === false) parts.push("staged privately");
  }
  if (Array.isArray(d.givers)) parts.push(`${(d.givers as unknown[]).length} giver(s)`);
  if (d.scope) parts.push(`scope: ${s(d.scope)}`);
  if (d.count !== undefined) parts.push(`${s(d.count)} item(s)`);
  if (d.sent !== undefined) parts.push(`${s(d.sent)} sent`);
  return parts.filter(Boolean).join(" · ");
}
