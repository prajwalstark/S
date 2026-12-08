"use client";

import { useRouter } from "next/navigation";
import { Select } from "@/components/ui/field";

export function EventPicker({ events, value, basePath }: { events: { id: string; name: string }[]; value?: string; basePath: string }) {
  const router = useRouter();
  return (
    <label className="flex items-center gap-3">
      <span className="text-sm text-mist">Exchange</span>
      <Select value={value ?? ""} onChange={(e) => router.push(e.target.value ? `${basePath}?event=${e.target.value}` : basePath)} className="h-10 min-w-64">
        <option value="">Choose an exchange…</option>
        {events.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </Select>
    </label>
  );
}
