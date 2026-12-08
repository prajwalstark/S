"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Archive, ArchiveRestore, CheckCircle2, DoorClosed, DoorOpen, ExternalLink, Lock, LockOpen, RotateCcw, Shuffle, Trash2 } from "lucide-react";
import { setAssignmentLockAction } from "@/app/admin/_actions/assignments";
import { deleteEventAction, resetDrawAction, setEventStatusAction, setRegistrationOpenAction } from "@/app/(app)/events/actions";
import { ConfirmDialog } from "@/components/ui/dialog";
import { ActionMenu, type MenuItem } from "@/components/ui/menu";
import type { EventStatus } from "@/lib/types";

type Ev = { id: string; name: string; status: EventStatus; registration_open: boolean; assignments_locked: boolean; assignments: number };
type Pending =
  | { kind: "archive" | "restore" | "complete" | "reset" | "lock" | "unlock" }
  | { kind: "delete" }
  | null;

/** Row-level management menu for an exchange. Every action is authorized again on the server. */
export function EventControls({ event, afterDelete }: { event: Ev; afterDelete?: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [pending, setPending] = useState<Pending>(null);
  const drawn = event.assignments > 0;
  const archived = event.status === "archived";

  const run = (fn: () => Promise<{ ok: true; message?: string } | { ok: false; error: string }>, then?: () => void) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message ?? "Done.");
        setPending(null);
        if (then) then();
        else router.refresh();
      } else toast.error(res.error);
    });

  const items: MenuItem[] = [
    { label: "Open exchange page", icon: <ExternalLink />, onSelect: () => router.push(`/events/${event.id}`) },
    { label: "Manage assignments", icon: <Shuffle />, onSelect: () => router.push(`/admin/assignments?event=${event.id}`) },
    { separator: true },
    event.registration_open
      ? { label: "Close registration", icon: <DoorClosed />, disabled: archived, onSelect: () => run(() => setRegistrationOpenAction(event.id, false)) }
      : { label: "Open registration", icon: <DoorOpen />, disabled: archived || drawn, onSelect: () => run(() => setRegistrationOpenAction(event.id, true)) },
    ...(drawn
      ? ([
          event.assignments_locked
            ? { label: "Unlock all assignments", icon: <LockOpen />, onSelect: () => setPending({ kind: "unlock" }) }
            : { label: "Lock all assignments", icon: <Lock />, onSelect: () => setPending({ kind: "lock" }) },
          { label: "Reset the draw", icon: <RotateCcw />, disabled: archived, onSelect: () => setPending({ kind: "reset" }) },
        ] as MenuItem[])
      : []),
    event.status === "drawn" ? { label: "Mark as completed", icon: <CheckCircle2 />, onSelect: () => setPending({ kind: "complete" }) } : { separator: true },
    archived
      ? { label: "Restore exchange", icon: <ArchiveRestore />, onSelect: () => setPending({ kind: "restore" }) }
      : { label: "Archive exchange", icon: <Archive />, onSelect: () => setPending({ kind: "archive" }) },
    { label: "Delete exchange", icon: <Trash2 />, tone: "danger", onSelect: () => setPending({ kind: "delete" }) },
  ];

  const copy: Record<Exclude<NonNullable<Pending>["kind"], "delete">, { title: string; description: string; label: string; tone: "danger" | "primary" }> = {
    archive: { title: `Archive “${event.name}”?`, description: "It becomes read-only for everyone and registration closes. You can restore it later.", label: "Archive", tone: "danger" },
    restore: { title: `Restore “${event.name}”?`, description: "It returns to planning (or drawn, if names were drawn).", label: "Restore", tone: "primary" },
    complete: { title: `Mark “${event.name}” as completed?`, description: "Use this once gifts have been exchanged.", label: "Mark completed", tone: "primary" },
    reset: {
      title: "Reset the draw?",
      description: "All assignments for this exchange are removed (history is kept) and everyone's reveal is cleared. You can draw again afterwards.",
      label: "Reset draw",
      tone: "danger",
    },
    lock: { title: "Lock every assignment?", description: "Locked assignments can't be changed by edits or regeneration until unlocked.", label: "Lock all", tone: "primary" },
    unlock: { title: "Unlock every assignment?", description: "They can be edited and regenerated again.", label: "Unlock all", tone: "primary" },
  };

  const onConfirm = (reason: string) => {
    if (!pending) return;
    switch (pending.kind) {
      case "archive":
        return run(() => setEventStatusAction(event.id, "archived", reason));
      case "restore":
        return run(() => setEventStatusAction(event.id, "planning", reason));
      case "complete":
        return run(() => setEventStatusAction(event.id, "completed", reason));
      case "reset":
        return run(() => resetDrawAction(event.id, reason));
      case "lock":
        return run(() => setAssignmentLockAction(event.id, null, true, reason));
      case "unlock":
        return run(() => setAssignmentLockAction(event.id, null, false, reason));
      case "delete":
        return run(() => deleteEventAction(event.id, reason), () => (afterDelete ? router.push(afterDelete) : router.refresh()));
    }
  };

  const meta = pending && pending.kind !== "delete" ? copy[pending.kind] : null;
  return (
    <>
      <ActionMenu items={items} label={`Actions for ${event.name}`} />
      <ConfirmDialog
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        onConfirm={onConfirm}
        loading={busy}
        requireReason={pending?.kind === "reset" || pending?.kind === "delete" || pending?.kind === "archive"}
        confirmText={pending?.kind === "delete" ? event.name : undefined}
        tone={pending?.kind === "delete" ? "danger" : (meta?.tone ?? "primary")}
        title={pending?.kind === "delete" ? `Delete “${event.name}” permanently?` : (meta?.title ?? "")}
        description={
          pending?.kind === "delete"
            ? "This removes the exchange, its participants, assignments and history. The audit log keeps a record. This can't be undone."
            : meta?.description
        }
        confirmLabel={pending?.kind === "delete" ? "Delete forever" : (meta?.label ?? "Confirm")}
      />
    </>
  );
}
