"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { FormAlert } from "@/components/forms/form-alert";
import { parseInviteInput } from "@/lib/invite-link";

export function JoinCodeForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="mx-auto mt-10 max-w-lg space-y-3 text-left"
      onSubmit={(e) => {
        e.preventDefault();
        const target = parseInviteInput(value);
        if (!target) return setError("That doesn't look like an invite link or code. Paste the whole link from your invitation.");
        setError(null);
        setPending(true);
        router.push(target);
      }}
    >
      <label htmlFor="invite" className="sr-only">
        Invite link or code
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          id="invite"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="https://…/join/… or code"
          autoComplete="off"
          spellCheck={false}
          className="h-14 flex-1"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "invite-error" : undefined}
        />
        <Button type="submit" size="lg" loading={pending}>
          Continue <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
      <div id="invite-error">
        <FormAlert>{error}</FormAlert>
      </div>
    </form>
  );
}
