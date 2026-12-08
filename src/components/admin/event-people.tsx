"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Mail, Trash2, UserPlus, UserRound } from "lucide-react";
import { assignToEventAction } from "@/app/admin/_actions/accounts";
import { addParticipantAction, removeParticipantAction, sendInvitesAction } from "@/app/(app)/events/actions";
import { DataTable, EmptyRow, SeatStatusBadge, Td, Th } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input, Label, Select } from "@/components/ui/field";
import { ActionMenu } from "@/components/ui/menu";
import { formatDateTime } from "@/lib/format";
import type { AdminParticipant } from "@/server/admin-data";

type AccountOption = { id: string; label: string };

export function EventPeopleAdmin({ eventId, people, accounts, locked }: { eventId: string; people: AdminParticipant[]; accounts: AccountOption[]; locked: boolean }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [removing, setRemoving] = useState<AdminParticipant | null>(null);
  const [accountId, setAccountId] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  const done = (res: { ok: true; message?: string } | { ok: false; error: string }, after?: () => void) => {
    if (res.ok) {
      toast.success(res.message ?? "Done.");
      after?.();
      router.refresh();
    } else toast.error(res.error);
  };

  return (
    <div className="space-y-6">
      <DataTable caption="Participants">
        <thead>
          <tr>
            <Th>Participant</Th>
            <Th>Account</Th>
            <Th>Seat</Th>
            <Th>Invitation</Th>
            <Th>Revealed</Th>
            <Th className="w-12">
              <span className="sr-only">Actions</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {people.length === 0 ? (
            <EmptyRow colSpan={6}>Nobody has been added yet.</EmptyRow>
          ) : (
            people.map((p) => (
              <tr key={p.id}>
                <Td>
                  <span className="font-medium text-snow">{p.display_name}</span>
                  {p.is_organizer && (
                    <Badge tone="gold" className="ml-2">
                      Organizer
                    </Badge>
                  )}
                </Td>
                <Td className="text-xs">
                  {p.profile ? (
                    <span className="flex items-center gap-1.5">
                      <UserRound className="size-3.5 text-dusk" aria-hidden="true" />
                      {p.profile.username ? `@${p.profile.username}` : (p.profile.email ?? "Account")}
                      {p.profile.status === "deactivated" && <Badge tone="red">Deactivated</Badge>}
                    </span>
                  ) : (
                    <span className="text-dusk">{p.invitation?.email ?? "No account yet"}</span>
                  )}
                </Td>
                <Td>
                  <SeatStatusBadge status={p.status} />
                </Td>
                <Td className="text-xs text-mist">
                  {p.invitation ? (
                    <>
                      <span className="capitalize">{p.invitation.status}</span>
                      {p.invitation.last_sent_at && <span className="block text-dusk">Sent {formatDateTime(p.invitation.last_sent_at)}</span>}
                    </>
                  ) : (
                    "—"
                  )}
                </Td>
                <Td className="text-xs">{p.revealed_at ? formatDateTime(p.revealed_at) : <span className="text-dusk">Not yet</span>}</Td>
                <Td className="text-right">
                  <ActionMenu
                    label={`Actions for ${p.display_name}`}
                    items={[
                      {
                        label: "Send invitation email",
                        icon: <Mail />,
                        disabled: !p.invitation?.email || Boolean(p.user_id),
                        hint: p.user_id ? "Already linked to an account" : undefined,
                        onSelect: () => start(async () => done(await sendInvitesAction(eventId, [p.id]))),
                      },
                      {
                        label: "Remove from exchange",
                        icon: <Trash2 />,
                        tone: "danger",
                        disabled: locked,
                        hint: locked ? "Reset the draw first" : undefined,
                        onSelect: () => setRemoving(p),
                      },
                    ]}
                  />
                </Td>
              </tr>
            ))
          )}
        </tbody>
      </DataTable>

      {locked ? (
        <p className="text-sm text-mist">Names have been drawn, so people can&apos;t be added or removed. Reset the draw from the actions menu to change the group.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="Add an existing account" description="Places a registered or guest account straight into this exchange." />
            <form
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                if (!accountId) return;
                start(async () => done(await assignToEventAction(accountId, eventId), () => setAccountId("")));
              }}
            >
              <div className="flex-1">
                <Label htmlFor="add-account">Account</Label>
                <Select id="add-account" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  <option value="">Choose an account…</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </Select>
              </div>
              <Button type="submit" loading={busy} disabled={!accountId}>
                <UserPlus className="size-4" aria-hidden="true" /> Add
              </Button>
            </form>
          </Card>
          <Card>
            <CardHeader title="Invite someone new" description="Reserves a seat and (optionally) emails a personal invitation link." />
            <form
              className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
              onSubmit={(e) => {
                e.preventDefault();
                start(async () =>
                  done(await addParticipantAction({ eventId, name, email, sendInvite: Boolean(email) }), () => {
                    setName("");
                    setEmail("");
                  }),
                );
              }}
            >
              <div>
                <Label htmlFor="add-name">Name</Label>
                <Input id="add-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
              </div>
              <div>
                <Label htmlFor="add-email">Email (optional)</Label>
                <Input id="add-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <Button type="submit" loading={busy} disabled={!name.trim()}>
                Add
              </Button>
            </form>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        loading={busy}
        requireReason
        title={`Remove ${removing?.display_name}?`}
        description="Their seat, exclusions and invitation are removed. The audit log keeps a record."
        confirmLabel="Remove"
        onConfirm={(reason) => start(async () => done(await removeParticipantAction(eventId, removing!.id, reason), () => setRemoving(null)))}
      />
    </div>
  );
}
