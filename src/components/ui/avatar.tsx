import { avatarHue, initials } from "@/lib/format";
import { cn } from "@/lib/cn";

export function Avatar({ name, size = "md", className }: { name: string; size?: "sm" | "md" | "lg" | "xl"; className?: string }) {
  const hue = avatarHue(name);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-display font-medium text-snow ring-1 ring-white/15",
        size === "sm" && "size-8 text-xs",
        size === "md" && "size-10 text-sm",
        size === "lg" && "size-14 text-lg",
        size === "xl" && "size-24 text-3xl",
        className,
      )}
      style={{
        background: `radial-gradient(circle at 30% 25%, hsl(${hue} 70% 62% / 0.95), hsl(${hue} 60% 28%) 70%)`,
        boxShadow: `0 8px 24px -10px hsl(${hue} 80% 50% / 0.6)`,
      }}
    >
      {initials(name)}
    </span>
  );
}
