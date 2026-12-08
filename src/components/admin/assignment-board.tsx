"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { AlertTriangle, ArrowRight, CheckCircle2, EyeOff, History, Lock, LockOpen, PencilLine, Send, Shuffle, Undo2 } from "lucide-react";
import {
  discardOverridesAction,
  publishOverridesAction,
  regenerateAssignmentsAction,
  saveAssignmentsAction,
  setAssignmentLockAction,
} from "@/app/admin/_actions/assignments";
import { DataTable, EmptyRow, Td, Th } from "@/components/admin/admin-ui";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Label, Select, Textarea } from "@/components/ui/field";
import { ActionMenu } from "@/components/ui/menu";
import { Switch } from "@/components/ui/switch";
import { buildExclusionSet, isExcluded, reassignWithSwap, validateAssignments, type Pair } from "@/lib/assignments/engine";
import { formatDateTime } from "@/lib/format";
import type { AssignmentBoard as Board, BoardRow } from "@/server/admin-data";
import { cn } from "@/lib/cn";

type Result = { ok: true; message?: string } | { ok: false; error: string };

const CHANGE_LABEL: Record<string, string> = {
  generated: "Drawn",
  regenerated: "Regenerated",
  manual_edit: "Edited & published",
  override_staged: "Staged override",
  override_published: "Override published",
  override_discarded: "Override discarded",
  locked: "Locked",
  unlocked: "Unlocked",
  reset: "Reset",
};

export function AssignmentBoard({ board }: { board: Board }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [editing, setEditing] = useState<BoardRow | null>(null);
  const [dialog, setDialog] = useState<null | "regenerate" | "publish" | "discard" | "lockAll" | "unlockAll">(null);
  const [publishNow, setPublishNow] = useState(false);
  const [notify, setNotify] = useState(true);

  const { event, rows, participants, exclusions } = board;
  const drawn = rows.some((r) => r.receiverId);
  const archived = event.status === "archived";
  const staged = rows.filter((r) => r.draftReceiverId);
  const lockedCount = rows.filter((r) => r.locked).length;
  const revealed = rows.filter((r) => r.revealedAt).length;

  const effective: Pair[] = useMemo(() => rows.filter((r) => r.receiverId).map((r) => ({ giver: r.giverId, receiver: r.draftReceiverId ?? r.receiverId! })), [rows]);
  const ctx = useMemo(
    () => ({
      participants: participants.map((p) => ({ id: p.id, name: p.name })),
      exclusions,
      locked: rows.filter((r) => r.locked && r.receiverId).map((r) => ({ giver: r.giverId, receiver: r.draftReceiverId ?? r.receiverId! })),
    }),
    [participants, exclusions, rows],
  );
  const issues = useMemo(() => (drawn ? validateAssignments(ctx, effective) : []), [ctx, effective, drawn]);

  const finish = (res: Result, after?: () => void) => {
    if (res.ok) {
      toast.success(res.message ?? "Saved.");
      after?.();
      setDialog(null);
      router.refresh();
    } else toast.error(res.error);
  };

  return (
    <div className="space-y-6">
      {/* Summary + validation */}
      <div className="grid gap-4 md:grid-cols-[1fr_auto]">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge tone="neutral">{participants.length} participants</Badge>
          {drawn ? <Badge tone="gold">{rows.filter((r) => r.receiverId).length} published</Badge> : <Badge tone="muted">Not drawn</Badge>}
          {staged.length > 0 && <Badge tone="red">{staged.length} staged privately</Badge>}
          {lockedCount > 0 && <Badge tone="blue">{lockedCount} locked</Badge>}
          {drawn && (
            <Badge tone="green">
              {revealed}/{rows.length} revealed
            </Badge>
          )}
          {drawn &&
            (issues.length === 0 ? (
              <span className="flex items-center gap-1.5 text-evergreen-400">
                <CheckCircle2 className="size-4" aria-hidden="true" /> Valid: everyone gives once and receives once
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-crimson-300">
                <AlertTriangle className="size-4" aria-hidden="true" /> {issues.length} problem{issues.length === 1 ? "" : "s"}
              </span>
            ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {staged.length > 0 && (
            <>
              <Button size="sm" variant="ghost" onClick={() => setDialog("discard")} disabled={archived}>
                <Undo2 className="size-4" aria-hidden="true" /> Discard staged
              </Button>
              <Button size="sm" variant="festive" onClick={() => setDialog("publish")} disabled={archived}>
                <Send className="size-4" aria-hidden="true" /> Publish {staged.length} staged
              </Button>
            </>
          )}
          {drawn && (
            <Button size="sm" variant="secondary" onClick={() => setDialog(event.assignments_locked ? "unlockAll" : "lockAll")}>
              {event.assignments_locked ? <LockOpen className="size-4" aria-hidden="true" /> : <Lock className="size-4" aria-hidden="true" />}
              {event.assignments_locked ? "Unlock all" : "Lock all"}
            </Button>
          )}
          <Button size="sm" variant={drawn ? "secondary" : "primary"} onClick={() => setDialog("regenerate")} disabled={archived || participants.length < 3}>
            <Shuffle className="size-4" aria-hidden="true" /> {drawn ? "Regenerate" : "Generate assignments"}
          </Button>
        </div>
      </div>

      {issues.length > 0 && (
        <ul className="space-y-1 rounded-2xl border border-crimson-400/30 bg-crimson-500/[0.06] p-4 text-sm text-crimson-300">
          {issues.map((i) => (
            <li key={i.kind + i.message}>• {i.message}</li>
          ))}
        </ul>
      )}
      {staged.length > 0 && (
        <p className="flex items-start gap-2 rounded-2xl border border-gold-400/25 bg-gold-400/[0.06] p-4 text-sm text-gold-100">
          <EyeOff className="mt-0.5 size-4 shrink-0 text-gold-300" aria-hidden="true" />
          Staged overrides are private. Participants keep seeing their published match and nobody is notified until you publish.
        </p>
      )}

      <DataTable caption="Assignments">
        <thead>
          <tr>
            <Th>Participant</Th>
            <Th>Assigned recipient</Th>
            <Th>Status</Th>
            <Th className="w-40 text-right">Action</Th>
          </tr>
        </thead>
        <tbody>
          {!drawn ? (
            <EmptyRow colSpan={4}>
              Names haven&apos;t been drawn yet. {participants.length < 3 ? "At least 3 active participants are needed." : "Use “Generate assignments” to draw now."}
            </EmptyRow>
          ) : (
            rows.map((r) => {
              const flagged = issues.some((i) => i.participantIds.includes(r.giverId));
              return (
                <tr key={r.giverId} className={cn("hover:bg-white/[0.015]", flagged && "bg-crimson-500/[0.05]")}>
                  <Td className="font-medium text-snow">{r.giverName}</Td>
                  <Td>
                    {r.draftReceiverId ? (
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-dusk line-through">{r.receiverName}</span>
                        <ArrowRight className="size-3.5 text-gold-300" aria-hidden="true" />
                        <span className="text-gold-100">{r.draftReceiverName}</span>
                        <span className="sr-only">(staged, not yet published)</span>
                      </span>
                    ) : (
                      <span className="text-snow">{r.receiverName ?? "—"}</span>
                    )}
                    {r.draftReason && <p className="mt-0.5 text-xs text-dusk">“{r.draftReason}”</p>}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1.5">
                      {r.draftReceiverId ? <Badge tone="red">Staged</Badge> : <Badge tone="gold">Published</Badge>}
                      {r.locked && (
                        <Badge tone="blue">
                          <Lock className="size-3" aria-hidden="true" /> Locked
                        </Badge>
                      )}
                      {r.revealedAt ? <Badge tone="green">Revealed</Badge> : <Badge tone="muted">Not revealed</Badge>}
                    </div>
                  </Td>
                  <Td className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(r)} disabled={archived || r.locked} title={r.locked ? "Unlock to edit" : undefined}>
                        <PencilLine className="size-4" aria-hidden="true" /> Edit
                      </Button>
                      <ActionMenu
                        label={`More actions for ${r.giverName}`}
                        items={[
                          r.locked
                            ? { label: "Unlock assignment", icon: <LockOpen />, onSelect: () => start(async () => finish(await setAssignmentLockAction(event.id, r.giverId, false))) }
                            : { label: "Lock assignment", icon: <Lock />, onSelect: () => start(async () => finish(await setAssignmentLockAction(event.id, r.giverId, true))) },
                        ]}
                      />
                    </div>
                  </Td>
                </tr>
              );
            })
          )}
        </tbody>
      </DataTable>

      <HistoryCard board={board} />

      {editing && (
        <EditAssignmentDialog
          key={editing.giverId}
          eventId={event.id}
          row={editing}
          effective={effective}
          ctx={ctx}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}

      <ConfirmDialog
        open={dialog === "regenerate"}
        onClose={() => setDialog(null)}
        loading={busy}
        requireReason
        tone={drawn ? "danger" : "primary"}
        title={drawn ? "Regenerate every unlocked assignment?" : "Generate assignments now?"}
        description={
          drawn
            ? `A fresh random draw replaces all ${rows.length - lockedCount} unlocked assignments. ${lockedCount ? `${lockedCount} locked assignment(s) are kept exactly.` : ""} Exclusions are respected.`
            : "Draws names for everyone using a cryptographically secure shuffle. Nobody gets themselves and exclusions are respected."
        }
        confirmLabel={drawn ? (publishNow ? "Regenerate & publish" : "Regenerate & stage") : "Draw names"}
        onConfirm={(reason) =>
          start(async () => finish(await regenerateAssignmentsAction(event.id, reason, drawn ? publishNow : true, notify)))
        }
      >
        {drawn && <PublishChoice publishNow={publishNow} setPublishNow={setPublishNow} />}
        {(!drawn || publishNow) && <NotifySwitch notify={notify} setNotify={setNotify} first={!drawn} />}
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === "publish"}
        onClose={() => setDialog(null)}
        loading={busy}
        tone="primary"
        title={`Publish ${staged.length} staged override${staged.length === 1 ? "" : "s"}?`}
        description="Affected givers will see a new reveal for their updated match. The full mapping is validated again before anything changes."
        confirmLabel="Publish now"
        requireReason
        onConfirm={(reason) => start(async () => finish(await publishOverridesAction(event.id, reason, notify)))}
      >
        <ul className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-white/[0.06] p-3 text-sm">
          {staged.map((r) => (
            <li key={r.giverId}>
              <span className="text-snow">{r.giverName}</span>: <span className="text-dusk line-through">{r.receiverName}</span> → <span className="text-gold-100">{r.draftReceiverName}</span>
            </li>
          ))}
        </ul>
        <NotifySwitch notify={notify} setNotify={setNotify} />
      </ConfirmDialog>

      <ConfirmDialog
        open={dialog === "discard"}
        onClose={() => setDialog(null)}
        loading={busy}
        title="Discard all staged overrides?"
        description="Every giver keeps their currently published match. The discarded changes stay in the history."
        confirmLabel="Discard"
        onConfirm={(reason) => start(async () => finish(await discardOverridesAction(event.id, reason)))}
      />

      <ConfirmDialog
        open={dialog === "lockAll" || dialog === "unlockAll"}
        onClose={() => setDialog(null)}
        loading={busy}
        tone="primary"
        title={dialog === "lockAll" ? "Lock every assignment?" : "Unlock every assignment?"}
        description={dialog === "lockAll" ? "Locked assignments can't be edited or regenerated until unlocked." : "Assignments can be edited and regenerated again."}
        confirmLabel={dialog === "lockAll" ? "Lock all" : "Unlock all"}
        onConfirm={(reason) => start(async () => finish(await setAssignmentLockAction(event.id, null, dialog === "lockAll", reason)))}
      />
    </div>
  );
}

function PublishChoice({ publishNow, setPublishNow }: { publishNow: boolean; setPublishNow: (v: boolean) => void }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-[0.8125rem] font-medium text-frost">When should participants see this?</legend>
      {[
        { value: false, title: "Stage privately", body: "Save as a private override. Nobody sees it or is notified until you publish." },
        { value: true, title: "Publish now", body: "Affected givers immediately get a fresh reveal of their new match." },
      ].map((o) => (
        <label
          key={String(o.value)}
          className={cn(
            "flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors",
            publishNow === o.value ? "border-gold-400/50 bg-gold-400/[0.07]" : "border-white/10 hover:border-white/20",
          )}
        >
          <input type="radio" name="publish" className="mt-1 accent-[var(--color-gold-400)]" checked={publishNow === o.value} onChange={() => setPublishNow(o.value)} />
          <span>
            <span className="block text-sm text-snow">{o.title}</span>
            <span className="block text-xs text-mist">{o.body}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

function NotifySwitch({ notify, setNotify, first }: { notify: boolean; setNotify: (v: boolean) => void; first?: boolean }) {
  return (
    <div className="rounded-xl border border-white/[0.06] p-3">
      <Switch
        checked={notify}
        onChange={setNotify}
        label="Email the affected participants"
        description={`${first ? "“Names have been drawn”" : "“Your assignment was updated”"} — the email never names the recipient.`}
      />
    </div>
  );
}

function EditAssignmentDialog({
  eventId,
  row,
  effective,
  ctx,
  onClose,
  onSaved,
}: {
  eventId: string;
  row: BoardRow;
  effective: Pair[];
  ctx: { participants: { id: string; name: string }[]; exclusions: [string, string][]; locked: Pair[] };
  onClose: () => void;
  onSaved: () => void;
}) {
  const current = row.draftReceiverId ?? row.receiverId ?? "";
  const [receiver, setReceiver] = useState(current);
  const [reason, setReason] = useState("");
  const [publishNow, setPublishNow] = useState(false);
  const [notify, setNotify] = useState(true);
  const [pending, start] = useTransition();
  const names = useMemo(() => new Map(ctx.participants.map((p) => [p.id, p.name])), [ctx.participants]);
  const excluded = useMemo(() => buildExclusionSet(ctx.exclusions), [ctx.exclusions]);

  const proposed = useMemo(() => (receiver && receiver !== current ? reassignWithSwap(effective, row.giverId, receiver) : effective), [effective, receiver, current, row.giverId]);
  const before = new Map(effective.map((m) => [m.giver, m.receiver]));
  const diff = proposed.filter((m) => before.get(m.giver) !== m.receiver);
  const issues = receiver !== current ? validateAssignments(ctx, proposed) : [];
  const canSave = diff.length > 0 && issues.length === 0 && reason.trim().length >= 3;

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Reassign ${row.giverName}`}
      description="Pick a new recipient. To keep everyone giving and receiving exactly once, the person who currently has that recipient takes over the old one automatically."
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button
            variant={publishNow ? "festive" : "primary"}
            loading={pending}
            disabled={!canSave}
            onClick={() =>
              start(async () => {
                const res = await saveAssignmentsAction({ eventId, mapping: proposed, reason: reason.trim(), publish: publishNow, notify: publishNow && notify });
                if (res.ok) {
                  toast.success(res.message ?? "Saved.");
                  onSaved();
                } else toast.error(res.error);
              })
            }
          >
            {publishNow ? "Save & publish" : "Stage privately"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <Label htmlFor="new-recipient">New recipient</Label>
          <Select id="new-recipient" value={receiver} onChange={(e) => setReceiver(e.target.value)}>
            {ctx.participants
              .filter((p) => p.id !== row.giverId)
              .map((p) => {
                const blocked = isExcluded(excluded, row.giverId, p.id);
                return (
                  <option key={p.id} value={p.id} disabled={blocked}>
                    {p.name}
                    {p.id === current ? " (current)" : ""}
                    {blocked ? " — excluded pair" : ""}
                  </option>
                );
              })}
          </Select>
        </div>

        {diff.length > 0 && (
          <div>
            <p className="mb-2 text-[0.8125rem] font-medium text-frost">This change will update</p>
            <ul className="space-y-1.5 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-sm">
              {diff.map((m) => (
                <li key={m.giver} className="flex flex-wrap items-center gap-1.5">
                  <span className="text-snow">{names.get(m.giver)}</span>
                  <span className="text-dusk">gives to</span>
                  <span className="text-dusk line-through">{names.get(before.get(m.giver) ?? "")}</span>
                  <ArrowRight className="size-3.5 text-gold-300" aria-hidden="true" />
                  <span className="text-gold-100">{names.get(m.receiver)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {issues.length > 0 && (
          <ul className="space-y-1 rounded-xl border border-crimson-400/30 bg-crimson-500/[0.06] p-3 text-sm text-crimson-300" role="alert">
            {issues.map((i) => (
              <li key={i.kind}>• {i.message}</li>
            ))}
            <li className="pt-1 text-xs text-mist">Choose a different recipient, or unlock the affected assignment first.</li>
          </ul>
        )}

        <PublishChoice publishNow={publishNow} setPublishNow={setPublishNow} />
        {publishNow && <NotifySwitch notify={notify} setNotify={setNotify} />}

        <Field label="Reason" hint="Required. Recorded in the assignment history and audit log.">
          {(a) => <Textarea {...a} value={reason} onChange={(e) => setReason(e.target.value)} rows={2} placeholder="e.g. They live together — swap requested by organizer" />}
        </Field>
      </div>
    </Dialog>
  );
}

function HistoryCard({ board }: { board: Board }) {
  const [showAll, setShowAll] = useState(false);
  const list = showAll ? board.history : board.history.slice(0, 12);
  return (
    <Card>
      <CardHeader eyebrow="Audit" title="Assignment history" description="Every draw, edit, override, lock and reset — with who did it and why." />
      {board.history.length === 0 ? (
        <p className="py-6 text-center text-sm text-mist">
          <History className="mx-auto mb-2 size-5 text-dusk" aria-hidden="true" />
          No changes recorded yet.
        </p>
      ) : (
        <>
          <ol className="divide-y divide-white/[0.05] text-sm">
            {list.map((h) => (
              <li key={h.id} className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr_auto] sm:items-center sm:gap-4">
                <time className="text-xs text-dusk" dateTime={h.created_at}>
                  {formatDateTime(h.created_at)}
                </time>
                <div className="min-w-0">
                  <p className="text-frost">
                    <span className="text-snow">{h.giver_name ?? "—"}</span>
                    {h.change_type === "locked" || h.change_type === "unlocked" ? null : (
                      <>
                        {": "}
                        <span className="text-dusk">{h.previous_receiver_name ?? "—"}</span> → <span className="text-snow">{h.new_receiver_name ?? "—"}</span>
                      </>
                    )}
                  </p>
                  <p className="truncate text-xs text-dusk">
                    {(h.actor_id && board.actorNames[h.actor_id]) || "System"}
                    {h.reason ? ` · “${h.reason}”` : ""}
                  </p>
                </div>
                <div className="flex gap-1.5">
                  <Badge tone={h.change_type.startsWith("override_staged") ? "red" : h.change_type === "locked" || h.change_type === "unlocked" ? "blue" : "gold"}>
                    {CHANGE_LABEL[h.change_type] ?? h.change_type}
                  </Badge>
                  {!h.published && <Badge tone="muted">Private</Badge>}
                </div>
              </li>
            ))}
          </ol>
          {board.history.length > 12 && (
            <Button variant="ghost" size="sm" className="mt-3" onClick={() => setShowAll((s) => !s)}>
              {showAll ? "Show less" : `Show all ${board.history.length}`}
            </Button>
          )}
        </>
      )}
    </Card>
  );
}
