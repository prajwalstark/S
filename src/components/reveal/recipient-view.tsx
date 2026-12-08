import { ExternalLink, Heart, ImageIcon, Lock, Palette, Ruler, ShieldAlert, ThumbsDown } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import type { RecipientPayload } from "@/lib/types";

const PRIORITY = { 1: { label: "Would love", tone: "red" as const }, 2: { label: "Would like", tone: "gold" as const }, 3: { label: "Nice idea", tone: "neutral" as const } };
const SIZE_LABELS: Record<string, string> = { top: "Top", bottom: "Bottom", dress: "Dress", shoe: "Shoe", ring: "Ring", hat: "Hat", gloves: "Gloves", other: "Other" };

function safeHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** The recipient's profile and wishlist, shown only to their Secret Santa. */
export function RecipientView({ recipient, budget }: { recipient: RecipientPayload; budget: string }) {
  const w = recipient.wishlist;
  const items = w?.items ?? [];
  const sizes = Object.entries(w?.sizes ?? {}).filter(([, v]) => v);
  const hasDetails = Boolean(w && (w.headline || w.interests?.length || w.favorite_colors || w.dislikes || w.allergies || w.notes || sizes.length));

  return (
    <div className="space-y-8">
      <div className="surface-raised relative overflow-hidden rounded-[2rem] p-7 text-center sm:p-10">
        <div aria-hidden="true" className="absolute inset-x-0 -top-24 mx-auto size-72 rounded-full bg-gold-300/15 blur-3xl" />
        <p className="eyebrow relative">You&apos;re the Secret Santa for</p>
        <Avatar name={recipient.display_name} size="xl" className="relative mx-auto mt-6" />
        <h2 className="relative mt-5 font-display text-5xl font-[350] tracking-tight text-snow sm:text-6xl">{recipient.display_name}</h2>
        {recipient.bio && <p className="relative mx-auto mt-4 max-w-md text-frost">{recipient.bio}</p>}
        <p className="relative mt-6 inline-flex items-center gap-2 rounded-full border border-white/10 bg-midnight-950/50 px-4 py-2 text-sm text-mist">
          <Lock className="size-3.5 text-gold-300" aria-hidden="true" /> Only you can see this · Budget {budget}
        </p>
      </div>

      {!recipient.has_account && (
        <p className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-5 text-center text-sm text-mist">
          {recipient.display_name} hasn&apos;t created an account yet, so there&apos;s no wishlist to peek at. Trust your instincts — or ask the organizer for a hint!
        </p>
      )}

      {hasDetails && w && (
        <section className="surface rounded-[1.75rem] p-7" aria-labelledby="about-title">
          <h3 id="about-title" className="font-display text-2xl text-snow">
            {w.headline || "A little about them"}
          </h3>
          {!!w.interests?.length && (
            <div className="mt-5">
              <p className="mb-2 flex items-center gap-2 text-sm text-mist">
                <Heart className="size-4 text-crimson-400" aria-hidden="true" /> Loves
              </p>
              <ul className="flex flex-wrap gap-2">
                {w.interests.map((i) => (
                  <li key={i}>
                    <Badge tone="gold">{i}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <dl className="mt-6 grid gap-5 text-sm sm:grid-cols-2">
            {w.favorite_colors && (
              <div>
                <dt className="flex items-center gap-2 text-mist">
                  <Palette className="size-4 text-gold-300" aria-hidden="true" /> Favorite colors
                </dt>
                <dd className="mt-1 text-snow">{w.favorite_colors}</dd>
              </div>
            )}
            {w.dislikes && (
              <div>
                <dt className="flex items-center gap-2 text-mist">
                  <ThumbsDown className="size-4 text-gold-300" aria-hidden="true" /> Please avoid
                </dt>
                <dd className="mt-1 whitespace-pre-line text-snow">{w.dislikes}</dd>
              </div>
            )}
            {w.allergies && (
              <div>
                <dt className="flex items-center gap-2 text-mist">
                  <ShieldAlert className="size-4 text-crimson-300" aria-hidden="true" /> Allergies
                </dt>
                <dd className="mt-1 whitespace-pre-line text-snow">{w.allergies}</dd>
              </div>
            )}
            {sizes.length > 0 && (
              <div>
                <dt className="flex items-center gap-2 text-mist">
                  <Ruler className="size-4 text-gold-300" aria-hidden="true" /> Sizes
                </dt>
                <dd className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-snow">
                  {sizes.map(([k, v]) => (
                    <span key={k}>
                      <span className="text-dusk">{SIZE_LABELS[k] ?? k}:</span> {v}
                    </span>
                  ))}
                </dd>
              </div>
            )}
          </dl>
          {w.notes && <p className="mt-6 whitespace-pre-line border-t border-white/[0.06] pt-5 text-sm leading-relaxed text-frost">{w.notes}</p>}
        </section>
      )}

      {recipient.has_account && (
        <section aria-labelledby="wishes-title">
          <h3 id="wishes-title" className="eyebrow mb-4">
            Their wishlist
          </h3>
          {items.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-mist">
              No wishes yet — check back soon, they may still be adding ideas.
            </p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {items.map((item) => {
                const host = item.url ? safeHost(item.url) : null;
                const priority = PRIORITY[item.priority] ?? PRIORITY[2];
                return (
                  <li key={item.id} className="surface flex gap-4 overflow-hidden rounded-2xl p-4">
                    <div className="grid size-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-midnight-950/60">
                      {item.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage
                        <img src={item.image_url} alt="" className="size-full object-cover" loading="lazy" />
                      ) : (
                        <ImageIcon className="size-6 text-dusk" aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <Badge tone={priority.tone}>{priority.label}</Badge>
                      <p className="mt-2 font-medium text-snow">{item.title}</p>
                      {item.description && <p className="mt-1 line-clamp-3 text-sm text-mist">{item.description}</p>}
                      {item.url && host && (
                        <a href={item.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-2 inline-flex items-center gap-1.5 text-sm text-gold-300 hover:underline">
                          {host} <ExternalLink className="size-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
