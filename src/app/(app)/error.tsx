"use client";

import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <EmptyState
      icon={<RotateCcw className="size-6" aria-hidden="true" />}
      title="Something went sideways"
      description="We couldn't load this page. Please try again — if it keeps happening, refresh or sign in again."
      action={<Button onClick={reset}>Try again</Button>}
    />
  );
}
