"use client";

import { cn } from "@/lib/cn";

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled,
  id,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
}) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-4", disabled && "cursor-not-allowed opacity-60")}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-300",
          checked ? "border-gold-400/60 bg-gold-400/80" : "border-white/15 bg-white/10",
        )}
      >
        <span
          className={cn(
            "inline-block size-[1.125rem] rounded-full bg-snow shadow-md transition-transform duration-300 ease-[var(--ease-cinematic)]",
            checked ? "translate-x-[1.3rem]" : "translate-x-[0.2rem]",
          )}
        />
      </button>
      <span>
        <span className="block text-sm font-medium text-snow">{label}</span>
        {description && <span className="mt-0.5 block text-[0.8125rem] text-mist">{description}</span>}
      </span>
    </label>
  );
}
