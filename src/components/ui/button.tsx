import Link from "next/link";
import { forwardRef, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./spinner";

type Variant = "primary" | "festive" | "secondary" | "ghost" | "danger" | "link";
type Size = "sm" | "md" | "lg";

export function buttonClasses({ variant = "primary", size = "md", className }: { variant?: Variant; size?: Size; className?: string } = {}) {
  return cn(
    "group/btn relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium tracking-tight",
    "transition-[transform,box-shadow,background-color,border-color,color,opacity] duration-300 ease-[var(--ease-cinematic)]",
    "disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
    size === "sm" && "h-9 px-4 text-[0.8125rem]",
    size === "md" && "h-11 px-6 text-sm",
    size === "lg" && "h-14 px-8 text-[0.9375rem]",
    variant === "primary" &&
      "bg-[linear-gradient(135deg,var(--color-gold-200),var(--color-gold-400)_45%,var(--color-gold-500))] text-midnight-950 shadow-[0_10px_40px_-12px_rgb(226_189_115/0.7),inset_0_1px_0_rgb(255_255_255/0.6)] hover:shadow-[0_14px_50px_-10px_rgb(226_189_115/0.9),inset_0_1px_0_rgb(255_255_255/0.7)] hover:-translate-y-0.5",
    variant === "festive" &&
      "bg-[linear-gradient(135deg,var(--color-crimson-400),var(--color-crimson-600))] text-snow shadow-glow-red hover:-translate-y-0.5 hover:brightness-110",
    variant === "secondary" &&
      "border border-white/15 bg-white/[0.03] text-snow hover:border-gold-400/60 hover:bg-white/[0.06] hover:text-gold-100",
    variant === "ghost" && "text-frost hover:bg-white/[0.06] hover:text-snow",
    variant === "danger" &&
      "border border-crimson-400/40 bg-crimson-600/15 text-crimson-300 hover:bg-crimson-600/30 hover:text-snow",
    variant === "link" && "h-auto px-0 text-gold-300 underline-offset-4 hover:underline",
    className,
  );
}

export type ButtonProps = ComponentProps<"button"> & { variant?: Variant; size?: Size; loading?: boolean };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant, size, loading, className, children, disabled, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClasses({ variant, size, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  );
});

export function ButtonLink({
  variant,
  size,
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClasses({ variant, size, className })} {...props} />;
}
