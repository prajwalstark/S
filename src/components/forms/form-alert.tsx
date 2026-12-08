import { AlertCircle, CheckCircle2, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function FormAlert({ tone = "error", children, className }: { tone?: "error" | "success" | "info"; children?: ReactNode; className?: string }) {
  if (!children) return null;
  const Icon = tone === "error" ? AlertCircle : tone === "success" ? CheckCircle2 : Info;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm leading-relaxed",
        tone === "error" && "border-crimson-400/30 bg-crimson-600/10 text-crimson-300",
        tone === "success" && "border-evergreen-400/30 bg-evergreen-700/20 text-evergreen-400",
        tone === "info" && "border-gold-400/25 bg-gold-400/[0.06] text-gold-200",
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}
