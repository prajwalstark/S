"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { ExternalLink, ImagePlus, ImageIcon, PencilLine, Plus, Trash2, X } from "lucide-react";
import { deleteWishlistItemAction, saveWishlistDetailsAction, saveWishlistItemAction } from "@/app/(app)/wishlist/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { Field, Input, Label, Textarea } from "@/components/ui/field";
import { EmptyState } from "@/components/ui/empty-state";
import { FormAlert } from "@/components/forms/form-alert";
import { useActionForm } from "@/hooks/use-action-form";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Wishlist, WishlistItem } from "@/lib/types";
import { ALLOWED_IMAGE_TYPES, MAX_IMAGE_BYTES, SIZE_KEYS, wishlistDetailsSchema, wishlistItemSchema, type WishlistItemInput } from "@/lib/validation/wishlist";
import { cn } from "@/lib/cn";

type Item = WishlistItem & { image_url: string | null };
type Errors = Record<string, { message?: string } | undefined>;

const SIZE_LABELS: Record<(typeof SIZE_KEYS)[number], string> = { top: "Top", bottom: "Bottom", dress: "Dress", shoe: "Shoe", ring: "Ring", hat: "Hat", gloves: "Gloves", other: "Other" };
const PRIORITIES = [
  { value: 1, label: "Would love", tone: "red" as const },
  { value: 2, label: "Would like", tone: "gold" as const },
  { value: 3, label: "Nice idea", tone: "neutral" as const },
];

export function WishlistEditor({ userId, wishlist, items }: { userId: string; wishlist: Wishlist | null; items: Item[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [deleting, setDeleting] = useState<Item | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.15fr]">
      <DetailsCard wishlist={wishlist} />

      <Card>
        <CardHeader
          eyebrow="Wishes"
          title={items.length ? `${items.length} wish${items.length === 1 ? "" : "es"}` : "Your wishes"}
          description="Add a few options at different price points — links and pictures help a lot."
          action={
            <Button size="sm" onClick={() => setEditing("new")}>
              <Plus className="size-4" aria-hidden="true" /> Add a wish
            </Button>
          }
        />
        {items.length === 0 ? (
          <EmptyState
            icon={<ImagePlus className="size-6" aria-hidden="true" />}
            title="Your list is empty"
            description="Add something you'd genuinely love — a book, a cozy scarf, an experience."
            action={<Button onClick={() => setEditing("new")}>Add your first wish</Button>}
          />
        ) : (
          <ul className="space-y-3">
            {items.map((item) => {
              const pr = PRIORITIES.find((p) => p.value === item.priority) ?? PRIORITIES[1];
              return (
                <li key={item.id} className="group flex gap-4 rounded-2xl border border-white/[0.06] bg-midnight-950/30 p-3.5 transition-colors hover:border-white/15">
                  <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl bg-midnight-950/70">
                    {item.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element -- signed URL from private storage
                      <img src={item.image_url} alt="" className="size-full object-cover" />
                    ) : (
                      <ImageIcon className="size-5 text-dusk" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <Badge tone={pr.tone}>{pr.label}</Badge>
                    <p className="mt-1.5 truncate font-medium text-snow">{item.title}</p>
                    {item.description && <p className="line-clamp-2 text-sm text-mist">{item.description}</p>}
                    {item.url && (
                      <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-1 inline-flex items-center gap-1 text-xs text-gold-300 hover:underline">
                        Link <ExternalLink className="size-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col gap-1 sm:flex-row sm:items-start">
                    <Button variant="ghost" size="sm" className="px-2.5" aria-label={`Edit ${item.title}`} onClick={() => setEditing(item)}>
                      <PencilLine className="size-4" aria-hidden="true" />
                    </Button>
                    <Button variant="ghost" size="sm" className="px-2.5 hover:text-crimson-300" aria-label={`Delete ${item.title}`} onClick={() => setDeleting(item)}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {editing && (
        <ItemDialog
          key={editing === "new" ? "new" : editing.id}
          userId={userId}
          item={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      )}
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        loading={pending}
        tone="danger"
        title={`Remove “${deleting?.title}”?`}
        confirmLabel="Remove"
        onConfirm={() =>
          start(async () => {
            const res = await deleteWishlistItemAction(deleting!.id);
            if (res.ok) {
              toast.success(res.message);
              setDeleting(null);
              router.refresh();
            } else toast.error(res.error);
          })
        }
      />
    </div>
  );
}

function DetailsCard({ wishlist }: { wishlist: Wishlist | null }) {
  const [interestDraft, setInterestDraft] = useState("");
  const { form, submit, pending, formError } = useActionForm({
    schema: wishlistDetailsSchema,
    action: saveWishlistDetailsAction,
    defaultValues: {
      headline: wishlist?.headline ?? "",
      interests: wishlist?.interests ?? [],
      favoriteColors: wishlist?.favorite_colors ?? "",
      dislikes: wishlist?.dislikes ?? "",
      allergies: wishlist?.allergies ?? "",
      notes: wishlist?.notes ?? "",
      sizes: Object.fromEntries(SIZE_KEYS.map((k) => [k, wishlist?.sizes?.[k] ?? ""])),
    },
    onSuccess: ({ message }) => {
      toast.success(message ?? "Saved.");
      form.reset(form.getValues());
    },
  });
  const { register, watch, setValue } = form;
  const errors = form.formState.errors as Errors;
  const interests = watch("interests") ?? [];

  const addInterest = () => {
    const v = interestDraft.trim().replace(/,$/, "");
    if (!v || interests.includes(v) || interests.length >= 30) return setInterestDraft("");
    setValue("interests", [...interests, v.slice(0, 40)], { shouldDirty: true });
    setInterestDraft("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addInterest();
    } else if (e.key === "Backspace" && !interestDraft && interests.length) {
      setValue("interests", interests.slice(0, -1), { shouldDirty: true });
    }
  };

  return (
    <Card>
      <CardHeader eyebrow="About you" title="Preferences" description="The details that turn a good gift into the perfect one." />
      <form onSubmit={submit} className="space-y-5" noValidate>
        <FormAlert>{formError}</FormAlert>
        <Field label="Your gift vibe in one line" optional error={errors.headline?.message}>
          {(a) => <Input {...a} {...register("headline")} placeholder="Cozy reader who never says no to good coffee" />}
        </Field>
        <div>
          <Label htmlFor="interest-input">Interests</Label>
          <div className="flex min-h-12 flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-midnight-950/50 px-3 py-2 focus-within:border-gold-400/70 focus-within:ring-4 focus-within:ring-gold-400/10">
            {interests.map((i) => (
              <span key={i} className="flex items-center gap-1 rounded-full border border-gold-400/30 bg-gold-400/10 py-0.5 pl-2.5 pr-1 text-sm text-gold-100">
                {i}
                <button
                  type="button"
                  aria-label={`Remove ${i}`}
                  className="grid size-5 place-items-center rounded-full hover:bg-white/10"
                  onClick={() => setValue("interests", interests.filter((x) => x !== i), { shouldDirty: true })}
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              </span>
            ))}
            <input
              id="interest-input"
              value={interestDraft}
              onChange={(e) => setInterestDraft(e.target.value)}
              onKeyDown={onKey}
              onBlur={addInterest}
              placeholder={interests.length ? "" : "Hiking, jazz, matcha… (press Enter)"}
              className="min-w-32 flex-1 bg-transparent py-1 text-[0.9375rem] text-snow outline-none placeholder:text-dusk"
            />
          </div>
        </div>
        <Field label="Favorite colors" optional error={errors.favoriteColors?.message}>
          {(a) => <Input {...a} {...register("favoriteColors")} placeholder="Forest green, cream, anything gold" />}
        </Field>
        <div>
          <p className="mb-2 text-[0.8125rem] font-medium text-frost">Sizes</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {SIZE_KEYS.map((k) => (
              <div key={k}>
                <label htmlFor={`size-${k}`} className="mb-1 block text-xs text-mist">
                  {SIZE_LABELS[k]}
                </label>
                <Input id={`size-${k}`} {...register(`sizes.${k}`)} className="h-10" maxLength={40} />
              </div>
            ))}
          </div>
        </div>
        <Field label="Please avoid" optional error={errors.dislikes?.message}>
          {(a) => <Textarea {...a} {...register("dislikes")} className="min-h-20" placeholder="Scented candles, novelty mugs…" />}
        </Field>
        <Field label="Allergies or dietary needs" optional error={errors.allergies?.message}>
          {(a) => <Input {...a} {...register("allergies")} placeholder="Tree nuts, wool" />}
        </Field>
        <Field label="Anything else your Santa should know" optional error={errors.notes?.message}>
          {(a) => <Textarea {...a} {...register("notes")} />}
        </Field>
        <Button type="submit" loading={pending} disabled={!form.formState.isDirty}>
          Save preferences
        </Button>
      </form>
    </Card>
  );
}

function ItemDialog({ userId, item, onClose, onSaved }: { userId: string; item: Item | null; onClose: () => void; onSaved: () => void }) {
  const [preview, setPreview] = useState<string | null>(item?.image_url ?? null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // Uploads made in this dialog that are not (yet) saved on the wish: removed if abandoned.
  const fresh = useRef<string | null>(null);
  const discardFresh = (keep?: string | null) => {
    const path = fresh.current;
    fresh.current = null;
    if (path && path !== keep) void getSupabaseBrowserClient().storage.from("wishlist-images").remove([path]);
  };
  const close = () => {
    discardFresh();
    onClose();
  };
  const { form, submit, pending, formError } = useActionForm({
    schema: wishlistItemSchema,
    action: (v: WishlistItemInput) => saveWishlistItemAction(v),
    defaultValues: {
      id: item?.id,
      title: item?.title ?? "",
      description: item?.description ?? "",
      url: item?.url ?? "",
      imagePath: item?.image_path ?? null,
      priority: (item?.priority ?? 2) as 1 | 2 | 3,
    },
    onSuccess: ({ message }) => {
      fresh.current = null;
      toast.success(message ?? "Saved.");
      onSaved();
    },
  });
  const { register, setValue, watch } = form;
  const errors = form.formState.errors as Errors;
  const priority = watch("priority");

  const upload = async (file: File) => {
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return toast.error("Please choose a JPG, PNG, WebP, GIF or AVIF image.");
    if (file.size > MAX_IMAGE_BYTES) return toast.error("Images can be up to 5 MB.");
    setUploading(true);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const supabase = getSupabaseBrowserClient();
      const { error } = await supabase.storage.from("wishlist-images").upload(path, file, { contentType: file.type, upsert: false, cacheControl: "3600" });
      if (error) throw error;
      discardFresh();
      fresh.current = path;
      setValue("imagePath", path, { shouldDirty: true });
      setPreview(URL.createObjectURL(file));
    } catch {
      toast.error("Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog
      open
      onClose={close}
      title={item ? "Edit wish" : "Add a wish"}
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button loading={pending} disabled={uploading} onClick={() => submit()}>
            {item ? "Save wish" : "Add wish"}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-5" noValidate>
        <FormAlert>{formError}</FormAlert>
        <Field label="What is it?" error={errors.title?.message}>
          {(a) => <Input {...a} {...register("title")} placeholder="A hardcover of The Night Circus" autoFocus />}
        </Field>
        <Field label="Details" optional error={errors.description?.message}>
          {(a) => <Textarea {...a} {...register("description")} className="min-h-20" placeholder="Edition, color, size, why you'd love it…" />}
        </Field>
        <Field label="Link" optional error={errors.url?.message}>
          {(a) => <Input {...a} {...register("url")} type="url" inputMode="url" placeholder="https://" />}
        </Field>
        <fieldset>
          <legend className="mb-2 text-[0.8125rem] font-medium text-frost">How much do you want it?</legend>
          <div className="grid grid-cols-3 gap-2">
            {PRIORITIES.map((p) => (
              <label
                key={p.value}
                className={cn(
                  "cursor-pointer rounded-xl border px-3 py-2.5 text-center text-sm transition-colors",
                  priority === p.value ? "border-gold-400/60 bg-gold-400/10 text-gold-100" : "border-white/10 text-mist hover:border-white/20",
                )}
              >
                <input type="radio" className="sr-only" value={p.value} checked={priority === p.value} onChange={() => setValue("priority", p.value as 1 | 2 | 3, { shouldDirty: true })} />
                {p.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <p className="mb-2 text-[0.8125rem] font-medium text-frost">Inspiration image <span className="font-normal text-dusk">Optional</span></p>
          <div className="flex items-center gap-4">
            <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl border border-white/10 bg-midnight-950/60">
              {preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- local preview / signed URL
                <img src={preview} alt="" className="size-full object-cover" />
              ) : (
                <ImageIcon className="size-6 text-dusk" aria-hidden="true" />
              )}
            </div>
            <div className="flex flex-col gap-2">
              <input
                ref={fileRef}
                type="file"
                accept={ALLOWED_IMAGE_TYPES.join(",")}
                className="sr-only"
                id="wish-image"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void upload(f);
                  e.target.value = "";
                }}
              />
              <Button type="button" variant="secondary" size="sm" loading={uploading} onClick={() => fileRef.current?.click()}>
                <ImagePlus className="size-4" aria-hidden="true" /> {preview ? "Replace image" : "Upload image"}
              </Button>
              {preview && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    discardFresh();
                    setPreview(null);
                    setValue("imagePath", null, { shouldDirty: true });
                  }}
                >
                  Remove image
                </Button>
              )}
              <p className="text-xs text-dusk">JPG, PNG, WebP or GIF · up to 5 MB</p>
            </div>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
