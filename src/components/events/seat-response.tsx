"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { respondToSeatAction } from "@/app/(app)/events/actions";
import { Button } from "@/components/ui/button";

export function SeatResponse({ eventId }: { eventId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const respond = (accept: boolean) =>
    start(async () => {
      const res = await respondToSeatAction(eventId, accept);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else toast.error(res.error);
    });
  return (
    <div className="flex shrink-0 gap-2">
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => respond(false)}>
        Decline
      </Button>
      <Button size="sm" loading={pending} onClick={() => respond(true)}>
        Accept
      </Button>
    </div>
  );
}
