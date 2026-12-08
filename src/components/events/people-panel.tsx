"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Copy, Mail, MoreHorizontal, Send, Trash2, UserPlus } from "lucide-react";
import { addParticipantAction, removeParticipantAction, sendInvitesAction } from "@/app/(app)/events/actions";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { relativeTime } from "@/lib/format";
import type { InvitationStatus, ParticipantStatus } from "@/lib/types";
import { copyText } from "./share-card";

export type PersonRow = {
  id: string;
  name: string;
  status: ParticipantStatus;
  isOrganizer: boolean;
  hasAccount: boolean;
  revealed: boolean;
  email: string | null;
  invitationStatus: InvitationStatus | null;
  inviteUrl: string | null;
  lastSentAt: string | null;
  lastError: string | null;
};

function StatusBadge({ row }: { row: PersonRow }) {
  if (row.status === "declined") return <Badge tone="red">Declined</Badge>;
  if (row.status === "joined") return <Badge tone="green" dot>Joined</Badge>;
  if (row.invitationStatus === "failed") return <Badge tone="red">Email failed</Badge>;
  if (row.invitationStatus === "sent") return <Badge tone="blue">Invited</Badge>;
  return <Badge tone="muted">Not invited yet</Badge>;
}

export function PeoplePanel({ eventId, rows, drawn, archived, emailConfigured }: { eventId: string; rows: PersonRow[]; drawn: boolean; archived: boolean; emailConfigured: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [sendInvite, setSendInvite] = useState(true);
  const [removing, setRemoving] = useState<PersonRow | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const uninvited = rows.filter((r) => r.email && !r.hasAccount && r.status === "pending" && r.invitationStatus !== "sent");

  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string; data?: unknown }>, after?: () => void) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        if (res.message) toast.success(res.message);
        const invite = (res.data as { inviteMessage?: string | null } | undefined)?.inviteMessage;
        if (invite) toast(invite);
        after?.();
        router.refresh();
      } else toast.error(res.error);
    });

  return (
    <Card>
      <CardHeader
        eyebrow="People"
        title={`${rows.filter((r) => r.status !== "declined").length} in the exchange`}
        description={drawn ? "Names are drawn. Reset the draw to add people." : "Add people by name; an email lets us send their private invitation."}
        action={
          uninvited.length > 0 && !archived ? (
            <Button size="sm" variant="secondary" loading={pending} onClick={() => run(() => sendInvitesAction(eventId))} disabled={!emailConfigured}>
              <Send className="size-4" aria-hidden="true" /> Send {uninvited.length} invite{uninvited.length === 1 ? "" : "s"}
            </Button>
          ) : null
        }
      />

      <ul className="divide-y divide-white/[0.06]">
        {rows.map((row) => (
          <li key={row.id} className="flex items-center gap-3 py-3.5">
            <Avatar name={row.name} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="flex flex-wrap items-center gap-2 text-snow">
                <span className="truncate">{row.name}</span>
                {row.isOrganizer && <Badge tone="gold">Organizer</Badge>}
                {drawn && row.status === "joined" && (row.revealed ? <Badge tone="green">Revealed</Badge> : <Badge tone="muted">Not revealed</Badge>)}
              </p>
              <p className="truncate text-[0.8125rem] text-dusk">
                {row.email ?? (row.hasAccount ? "Has an account" : "No email — share their personal link")}
                {row.lastSentAt && ` · invited ${relativeTime(row.lastSentAt)}`}
              </p>
            </div>
            <StatusBadge row={row} />
            {!archived && !row.isOrganizer && (
              <div className="relative">
                <button
                  type="button"
                  aria-label={`Actions for ${row.name}`}
                  aria-expanded={menu === row.id}
                  onClick={() => setMenu(menu === row.id ? null : row.id)}
                  className="grid size-9 place-items-center rounded-full text-mist hover:bg-white/10 hover:text-snow"
                >
                  <MoreHorizontal className="size-4" aria-hidden="true" />
                </button>
                {menu === row.id && (
                  <div role="menu" className="surface-raised absolute right-0 top-10 z-20 w-56 rounded-2xl p-1.5 [animation:dialog-in_0.25s_var(--ease-cinematic)]" onMouseLeave={() => setMenu(null)}>
                    {row.inviteUrl && (
                      <button
                        role="menuitem"
                        type="button"
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-snow hover:bg-white/[0.06]"
                        onClick={async () => {
                          setMenu(null);
                          if (await copyText(row.inviteUrl!)) toast.success(`Copied ${row.name}'s personal invite link.`);
                        }}
                      >
                        <Copy className="size-4 text-gold-300" aria-hidden="true" /> Copy personal link
                      </button>
                    )}
                    {row.email && !row.hasAccount && row.status !== "declined" && emailConfigured && (
                      <button
                        role="menuitem"
                        type="button"
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-snow hover:bg-white/[0.06]"
                        onClick={() => {
                          setMenu(null);
                          run(() => sendInvitesAction(eventId, [row.id]));
                        }}
                      >
                        <Mail className="size-4 text-gold-300" aria-hidden="true" /> {row.invitationStatus === "sent" ? "Resend invitation" : "Send invitation"}
                      </button>
                    )}
                    <button
                      role="menuitem"
                      type="button"
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-crimson-300 hover:bg-crimson-500/10"
                      onClick={() => {
                        setMenu(null);
                        setRemoving(row);
                      }}
                    >
                      <Trash2 className="size-4" aria-hidden="true" /> Remove
                    </button>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>

      {!drawn && !archived && (
        <form
          className="mt-6 space-y-4 rounded-2xl border border-white/[0.07] bg-midnight-950/30 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            run(
              () => addParticipantAction({ eventId, name, email, sendInvite }),
              () => {
                setName("");
                setEmail("");
              },
            );
          }}
        >
          <p className="flex items-center gap-2 text-sm font-medium text-snow">
            <UserPlus className="size-4 text-gold-300" aria-hidden="true" /> Add someone
          </p>
          <div className="grid gap-3 sm:grid-cols-[1fr_1.2fr_auto]">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" aria-label="Name" required maxLength={80} />
            <Input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email (optional)" type="email" aria-label="Email" />
            <Button type="submit" loading={pending} disabled={!name.trim()}>
              Add
            </Button>
          </div>
          {email && emailConfigured && <Switch checked={sendInvite} onChange={setSendInvite} label="Email their invitation now" />}
          {!emailConfigured && <p className="text-xs text-dusk">Email isn&apos;t configured on this server — copy each person&apos;s personal link instead.</p>}
        </form>
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        title={`Remove ${removing?.name}?`}
        description={drawn ? "Names have been drawn — removing someone resets the draw for everyone." : "They'll lose access to this exchange."}
        confirmLabel="Remove"
        tone="danger"
        loading={pending}
        onConfirm={() => run(() => removeParticipantAction(eventId, removing!.id), () => setRemoving(null))}
      />
    </Card>
  );
}
