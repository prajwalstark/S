"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./button";
import { Field, Input, Textarea } from "./field";

/**
 * Accessible modal built on the native <dialog> element: focus is trapped,
 * Escape closes, the page behind is inert, and focus returns on close.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg";
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={cn(
        "m-auto max-h-[90dvh] w-[min(94vw,var(--w))] overflow-visible bg-transparent p-0 text-snow",
        "backdrop:bg-midnight-950/75 backdrop:backdrop-blur-sm open:animate-[dialog-in_0.45s_var(--ease-cinematic)]",
      )}
      style={{ ["--w" as string]: size === "sm" ? "26rem" : size === "lg" ? "44rem" : "34rem" }}
    >
      {open && (
        <div className="surface-raised relative max-h-[90dvh] overflow-y-auto rounded-3xl p-6 sm:p-8">
          <button
            type="button"
            onClick={onClose}
            className="absolute right-4 top-4 rounded-full p-2 text-mist transition hover:bg-white/10 hover:text-snow"
            aria-label="Close dialog"
          >
            <X className="size-4" />
          </button>
          <h2 className="pr-8 font-display text-2xl text-snow">{title}</h2>
          {description && <div className="mt-2 text-sm text-mist">{description}</div>}
          {children && <div className="mt-6">{children}</div>}
          {footer && <div className="mt-8 flex flex-wrap justify-end gap-3">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

/** Confirmation for destructive / sensitive actions, optionally collecting a reason or a typed confirmation. */
export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  tone = "danger",
  requireReason,
  confirmText,
  loading,
  children,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void | Promise<void>;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: string;
  tone?: "danger" | "primary";
  requireReason?: boolean;
  /** If set, the user must type this exact text to enable the button. */
  confirmText?: string;
  loading?: boolean;
  children?: ReactNode;
}) {
  const [reason, setReason] = useState("");
  const [typed, setTyped] = useState("");
  const reasonOk = !requireReason || reason.trim().length >= 3;
  const typedOk = !confirmText || typed.trim() === confirmText;

  // Reset the inputs whenever the dialog closes (state adjustment during render).
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setReason("");
      setTyped("");
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            loading={loading}
            disabled={!reasonOk || !typedOk}
            onClick={() => onConfirm(reason.trim())}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {(children || requireReason || confirmText) && (
        <div className="space-y-4">
          {children}
          {requireReason && (
            <Field label="Reason" hint="Recorded in the audit log.">
              {(p) => <Textarea {...p} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} placeholder="Why is this change needed?" />}
            </Field>
          )}
          {confirmText && (
            <Field label={<>Type <span className="font-mono text-gold-300">{confirmText}</span> to confirm</>}>
              {(p) => <Input {...p} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />}
            </Field>
          )}
        </div>
      )}
    </Dialog>
  );
}
