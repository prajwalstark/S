import { cn } from "@/lib/cn";

/** A gentle, dependency-free strength hint (the server enforces the real rules). */
export function passwordScore(value: string) {
  let score = 0;
  if (value.length >= 10) score++;
  if (value.length >= 14) score++;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score++;
  if (/\d/.test(value)) score++;
  if (/[^A-Za-z0-9]/.test(value)) score++;
  if (/(.)\1{2,}/.test(value) || /^(password|letmein|qwerty|123456)/i.test(value)) score = Math.max(0, score - 2);
  return Math.min(4, score);
}

const LABELS = ["Too weak", "Weak", "Fair", "Strong", "Excellent"];

export function PasswordStrength({ value }: { value: string }) {
  if (!value) return null;
  const score = passwordScore(value);
  return (
    <div className="-mt-2" aria-live="polite">
      <div className="flex gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn(
              "h-1 flex-1 rounded-full bg-white/10 transition-colors duration-500",
              i < score && (score <= 1 ? "bg-crimson-400" : score === 2 ? "bg-gold-500" : "bg-evergreen-400"),
            )}
          />
        ))}
      </div>
      <p className="mt-1.5 text-xs text-mist">Strength: {LABELS[score]}</p>
    </div>
  );
}
