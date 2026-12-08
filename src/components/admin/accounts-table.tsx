"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarMinus, CalendarPlus, KeyRound, PencilLine, ShieldCheck, Trash2, UserCheck, UserPlus, UserX } from "lucide-react";
import { assignToEventAction, deleteAccountAction, removeFromEventAction, setAccountStatusAction, setRoleAction } from "@/app/admin/_actions/accounts";
import { CreateAccountDialog, EditAccountDialog, ResetPasswordDialog } from "@/components/admin/account-dialogs";
import { AccountStatusBadge, DataTable, EmptyRow, Td, Th } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Label, Select } from "@/components/ui/field";
import { ActionMenu } from "@/components/ui/menu";
import { formatDateTime, relativeTime } from "@/lib/format";
import type { AppRole } from "@/lib/types";
import { ACCOUNT_TYPE_LABEL, type AccountType } from "@/lib/validation/admin";
import type { AdminAccount } from "@/server/admin-data";

type Modal =
  | { kind: "create" }
  | { kind: "edit" | "reset" | "deactivate" | "reactivate" | "delete" | "role" | "assign" | "unassign"; account: AdminAccount }
  | null;

const ROLE_TONE: Record<AppRole, "gold" | "neutral" | "blue"> = { admin: "gold", participant: "neutral", guest: "blue" };

export function AccountsTable({
  accounts,
  events,
  defaultType,
  currentUserId,
  startCreating,
}: {
  accounts: AdminAccount[];
  events: { id: string; name: string }[];
  defaultType: AccountType;
  currentUserId: string;
  startCreating?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const [busy, start] = useTransition();
  const [modal, setModal] = useState<Modal>(startCreating ? { kind: "create" } : null);
  const [role, setRole] = useState<AppRole>("participant");
  const [eventId, setEventId] = useState("");
  const [seatId, setSeatId] = useState("");

  const close = () => {
    setModal(null);
    if (search.get("new")) router.replace(pathname);
  };
  const finish = (res: { ok: true; message?: string } | { ok: false; error: string }) => {
    if (res.ok) {
      toast.success(res.message ?? "Done.");
      setModal(null);
      router.refresh();
    } else toast.error(res.error);
  };
  const acc = modal && modal.kind !== "create" ? modal.account : null;

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setModal({ kind: "create" })}>
          <UserPlus className="size-4" aria-hidden="true" /> Create {defaultType === "guest" ? "guest account" : defaultType === "admin" ? "administrator" : "account"}
        </Button>
      </div>

      <DataTable caption="Accounts">
        <thead>
          <tr>
            <Th>Name</Th>
            <Th>Sign-in</Th>
            <Th>Type</Th>
            <Th>Status</Th>
            <Th>Exchanges</Th>
            <Th>Last login</Th>
            <Th>Created</Th>
            <Th className="w-12">
              <span className="sr-only">Actions</span>
            </Th>
          </tr>
        </thead>
        <tbody>
          {accounts.length === 0 ? (
            <EmptyRow colSpan={8}>No accounts match these filters.</EmptyRow>
          ) : (
            accounts.map((a) => {
              const self = a.id === currentUserId;
              const guestLogin = a.email?.endsWith(".invalid");
              return (
                <tr key={a.id} className="hover:bg-white/[0.015]">
                  <Td>
                    <span className="font-medium text-snow">{a.full_name}</span>
                    {self && (
                      <Badge tone="muted" className="ml-2">
                        You
                      </Badge>
                    )}
                    {a.must_change_password && <p className="text-xs text-gold-300">Temporary password — not yet changed</p>}
                  </Td>
                  <Td className="text-xs">
                    {a.username && <p className="text-frost">@{a.username}</p>}
                    {a.email && !guestLogin && <p className="text-dusk">{a.email}</p>}
                  </Td>
                  <Td>
                    <Badge tone={ROLE_TONE[a.role]}>{ACCOUNT_TYPE_LABEL[a.role]}</Badge>
                  </Td>
                  <Td>
                    <AccountStatusBadge status={a.status} />
                  </Td>
                  <Td className="max-w-56 text-xs">
                    {a.seats.length ? (
                      <ul className="space-y-0.5">
                        {a.seats.slice(0, 3).map((s) => (
                          <li key={s.id} className="truncate">
                            {s.event_name}
                          </li>
                        ))}
                        {a.seats.length > 3 && <li className="text-dusk">+{a.seats.length - 3} more</li>}
                      </ul>
                    ) : (
                      <span className="text-dusk">None</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-xs" title={a.last_login_at ? formatDateTime(a.last_login_at) : undefined}>
                    {a.last_login_at ? relativeTime(a.last_login_at) : <span className="text-dusk">Never</span>}
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-dusk">{formatDateTime(a.created_at)}</Td>
                  <Td className="text-right">
                    <ActionMenu
                      label={`Actions for ${a.full_name}`}
                      items={[
                        { label: "Edit details", icon: <PencilLine />, onSelect: () => setModal({ kind: "edit", account: a }) },
                        { label: "Reset password", icon: <KeyRound />, disabled: self, hint: self ? "Use Settings for your own password" : undefined, onSelect: () => setModal({ kind: "reset", account: a }) },
                        {
                          label: "Change account type",
                          icon: <ShieldCheck />,
                          disabled: self,
                          onSelect: () => {
                            setRole(a.role);
                            setModal({ kind: "role", account: a });
                          },
                        },
                        { separator: true },
                        {
                          label: "Assign to exchange",
                          icon: <CalendarPlus />,
                          onSelect: () => {
                            setEventId("");
                            setModal({ kind: "assign", account: a });
                          },
                        },
                        {
                          label: "Remove from exchange",
                          icon: <CalendarMinus />,
                          disabled: a.seats.length === 0,
                          onSelect: () => {
                            setSeatId(a.seats[0]?.id ?? "");
                            setModal({ kind: "unassign", account: a });
                          },
                        },
                        { separator: true },
                        a.status === "active"
                          ? { label: "Deactivate", icon: <UserX />, tone: "danger", disabled: self, onSelect: () => setModal({ kind: "deactivate", account: a }) }
                          : { label: "Reactivate", icon: <UserCheck />, onSelect: () => setModal({ kind: "reactivate", account: a }) },
                        { label: "Delete account", icon: <Trash2 />, tone: "danger", disabled: self, onSelect: () => setModal({ kind: "delete", account: a }) },
                      ]}
                    />
                  </Td>
                </tr>
              );
            })
          )}
        </tbody>
      </DataTable>

      {modal?.kind === "create" && <CreateAccountDialog defaultType={defaultType} events={events} onClose={close} onCreated={() => router.refresh()} />}
      {modal?.kind === "edit" && (
        <EditAccountDialog
          account={modal.account}
          onClose={close}
          onSaved={() => {
            setModal(null);
            router.refresh();
          }}
        />
      )}
      {modal?.kind === "reset" && <ResetPasswordDialog account={modal.account} onClose={close} />}

      <ConfirmDialog
        open={modal?.kind === "deactivate" || modal?.kind === "reactivate"}
        onClose={close}
        loading={busy}
        tone={modal?.kind === "deactivate" ? "danger" : "primary"}
        requireReason={modal?.kind === "deactivate"}
        title={modal?.kind === "deactivate" ? `Deactivate ${acc?.full_name}?` : `Reactivate ${acc?.full_name}?`}
        description={
          modal?.kind === "deactivate"
            ? "They're signed out of new sessions and can't sign in. Their seats, wishlist and assignments are kept."
            : "They'll be able to sign in again with their existing password."
        }
        confirmLabel={modal?.kind === "deactivate" ? "Deactivate" : "Reactivate"}
        onConfirm={(reason) => void (acc && start(async () => finish(await setAccountStatusAction(acc.id, modal?.kind === "deactivate" ? "deactivated" : "active", reason))))}
      />

      <ConfirmDialog
        open={modal?.kind === "delete"}
        onClose={close}
        loading={busy}
        requireReason
        confirmText={acc?.username ?? acc?.full_name}
        title={`Delete ${acc?.full_name}'s account?`}
        description="The sign-in, profile, wishlist and images are permanently removed. Seats in exchanges stay under their name so draws remain valid. This can't be undone."
        confirmLabel="Delete account"
        onConfirm={(reason) => void (acc && start(async () => finish(await deleteAccountAction(acc.id, reason))))}
      />

      <ConfirmDialog
        open={modal?.kind === "role"}
        onClose={close}
        loading={busy}
        tone="primary"
        requireReason
        title={`Change ${acc?.full_name}'s account type`}
        description="Only administrators can change account types — users can never change their own."
        confirmLabel="Save type"
        onConfirm={(reason) => void (acc && start(async () => finish(await setRoleAction(acc.id, role, reason))))}
      >
        <div>
          <Label htmlFor="role">Account type</Label>
          <Select id="role" value={role} onChange={(e) => setRole(e.target.value as AppRole)}>
            {(["guest", "participant", "admin"] as const).map((t) => (
              <option key={t} value={t}>
                {ACCOUNT_TYPE_LABEL[t]}
              </option>
            ))}
          </Select>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={modal?.kind === "assign"}
        onClose={close}
        loading={busy}
        tone="primary"
        title={`Add ${acc?.full_name} to an exchange`}
        description="They join immediately (no invitation needed). Exchanges where names were already drawn can't take new people."
        confirmLabel="Add to exchange"
        onConfirm={() => void (acc && eventId && start(async () => finish(await assignToEventAction(acc.id, eventId))))}
      >
        <div>
          <Label htmlFor="assign-event">Exchange</Label>
          <Select id="assign-event" value={eventId} onChange={(e) => setEventId(e.target.value)}>
            <option value="">Choose…</option>
            {events
              .filter((e) => !acc?.seats.some((s) => s.event_id === e.id))
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
          </Select>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={modal?.kind === "unassign"}
        onClose={close}
        loading={busy}
        requireReason
        title={`Remove ${acc?.full_name} from an exchange`}
        description="Not possible once names are drawn — reset that exchange's draw first."
        confirmLabel="Remove"
        onConfirm={(reason) => void (seatId && start(async () => finish(await removeFromEventAction(seatId, reason))))}
      >
        <div>
          <Label htmlFor="unassign-seat">Exchange</Label>
          <Select id="unassign-seat" value={seatId} onChange={(e) => setSeatId(e.target.value)}>
            {acc?.seats.map((s) => (
              <option key={s.id} value={s.id}>
                {s.event_name}
              </option>
            ))}
          </Select>
        </div>
      </ConfirmDialog>
    </>
  );
}
