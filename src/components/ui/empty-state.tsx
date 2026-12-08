import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center", className)}>
      {icon && (
        <div className="mb-5 grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-gold-400/20 to-crimson-500/10 text-gold-300 ring-1 ring-gold-400/20 animate-float">
          {icon}
        </div>
      )}
      <h3 className="font-display text-xl text-snow">{title}</h3>
      {description && <p className="mt-2 max-w-sm text-sm text-mist">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
