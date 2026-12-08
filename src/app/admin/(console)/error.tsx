"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function AdminError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <EmptyState
      icon={<RotateCcw className="size-6" aria-hidden="true" />}
      title="This view couldn't load"
      description="The request failed or your admin session needs to be verified again. Try again, or sign in once more."
      action={<Button onClick={reset}>Try again</Button>}
    />
  );
}
