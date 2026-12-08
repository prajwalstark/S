import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { audit } from "@/server/audit";
import { isEmailConfigured } from "@/server/email";
import { serverEnv, isServiceRoleConfigured } from "@/server/env";
import { sendReminder } from "@/server/notifications";

export const dynamic = "force-dynamic";

const DAY = 86_400_000;

function authorized(req: NextRequest) {
  const secret = serverEnv.cronSecret;
  if (!secret) return false;
  const header = req.headers.get("authorization") ?? "";
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Daily job (see vercel.json): one reminder a week before the exchange and one
 * the day before, for events whose names have been drawn. Each reminder is
 * claimed with a conditional update first, so overlapping runs never double-send.
 */
export async function GET(req: NextRequest) {
  if (!authorized(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isServiceRoleConfigured() || !isEmailConfigured()) {
    return NextResponse.json({ ok: true, skipped: "Email or service role is not configured." });
  }

  const admin = getSupabaseAdmin();
  const now = Date.now();
  const windows = [
    { column: "reminder_7d_sent_at", from: now + DAY, to: now + 7 * DAY },
    { column: "reminder_1d_sent_at", from: now, to: now + DAY },
  ] as const;

  const report: { eventId: string; window: string; sent: number; failed: number }[] = [];
  for (const w of windows) {
    const { data: due, error } = await admin
      .from("events")
      .select("id, exchange_at")
      .eq("status", "drawn")
      .is(w.column, null)
      .gt("exchange_at", new Date(w.from).toISOString())
      .lte("exchange_at", new Date(w.to).toISOString())
      .limit(200);
    if (error) return NextResponse.json({ error: "Query failed" }, { status: 500 });

    for (const event of due ?? []) {
      const { data: claimed } = await admin
        .from("events")
        .update({ [w.column]: new Date().toISOString() })
        .eq("id", event.id)
        .is(w.column, null)
        .select("id")
        .maybeSingle();
      if (!claimed) continue;
      const days = Math.max(1, Math.ceil((new Date(event.exchange_at).getTime() - now) / DAY));
      const r = await sendReminder(event.id, days);
      report.push({ eventId: event.id, window: w.column, sent: r.sent, failed: r.failed });
      await audit({ actorId: null, action: "event.reminder_sent", entityType: "event", entityId: event.id, eventId: event.id, details: { automatic: true, days, sent: r.sent, failed: r.failed } });
    }
  }
  return NextResponse.json({ ok: true, reminders: report.length, report });
}
