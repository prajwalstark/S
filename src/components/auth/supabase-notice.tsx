import { isSupabaseConfigured } from "@/lib/env";
import { FormAlert } from "@/components/forms/form-alert";

/** Shown in development when the Supabase environment variables are missing. */
export function SupabaseNotice() {
  if (isSupabaseConfigured()) return null;
  return (
    <FormAlert tone="info" className="mb-6">
      Supabase isn&apos;t configured yet. Copy <code className="font-mono text-xs">.env.example</code> to{" "}
      <code className="font-mono text-xs">.env.local</code> and add your project URL and keys — see the README.
    </FormAlert>
  );
}
