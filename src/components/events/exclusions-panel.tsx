"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { setExclusionsAction } from "@/app/(app)/events/actions";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Select } from "@/components/ui/field";

type Person = { id: string; name: string };

export function ExclusionsPanel({ eventId, people, pairs, disabled }: { eventId: string; people: Person[]; pairs: [string, string][]; disabled: boolean }) {
  const router = useRouter();
  const [rows, setRows] = useState<[string, string][]>(pairs);
  const [pending, start] = useTransition();
  const dirty = JSON.stringify(rows) !== JSON.stringify(pairs);
  const invalid = rows.some(([a, b]) => a === b);
  const name = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone";

  const save = () =>
    start(async () => {
      const res = await setExclusionsAction(eventId, rows);
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else toast.error(res.error);
    });

  return (
    <Card>
      <CardHeader
        eyebrow="Exclusions"
        title="Who shouldn't draw whom"
        description={disabled ? "Exclusions are fixed once names are drawn." : "Pairs here will never be matched with each other — in either direction."}
      />
      {disabled ? (
        rows.length ? (
          <ul className="space-y-2 text-sm text-frost">
            {rows.map(([a, b]) => (
              <li key={`${a}-${b}`}>
                {name(a)} <span className="text-dusk">and</span> {name(b)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-dusk">No exclusions.</p>
        )
      ) : people.length < 2 ? (
        <p className="text-sm text-dusk">Add a few people first.</p>
      ) : (
        <div className="space-y-3">
          {rows.map(([a, b], i) => (
            <div key={i} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2">
              <Select aria-label={`Exclusion ${i + 1}, first person`} value={a} onChange={(e) => setRows(rows.map((r, j) => (j === i ? [e.target.value, r[1]] : r)))}>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <span className="text-xs text-dusk">&amp;</span>
              <Select aria-label={`Exclusion ${i + 1}, second person`} value={b} onChange={(e) => setRows(rows.map((r, j) => (j === i ? [r[0], e.target.value] : r)))}>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
              <Button variant="ghost" className="px-3" aria-label={`Remove exclusion ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}>
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            </div>
          ))}
          {invalid && <p className="text-xs text-crimson-300">Pick two different people for each exclusion.</p>}
          <div className="flex flex-wrap gap-3 pt-2">
            <Button variant="secondary" size="sm" onClick={() => setRows([...rows, [people[0].id, people[1].id]])}>
              <Plus className="size-4" aria-hidden="true" /> Add exclusion
            </Button>
            {dirty && (
              <Button size="sm" loading={pending} disabled={invalid} onClick={save}>
                Save exclusions
              </Button>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
