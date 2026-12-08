import type { Metadata } from "next";
import { Lock } from "lucide-react";
import { WishlistEditor } from "@/components/wishlist/wishlist-editor";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Wishlist, WishlistItem } from "@/lib/types";
import { requireUser } from "@/server/auth";

export const metadata: Metadata = { title: "Your wishlist" };

export default async function WishlistPage() {
  const user = await requireUser("/wishlist");
  const supabase = await createSupabaseServerClient();
  const [{ data: wishlist }, { data: items }] = await Promise.all([
    supabase.from("wishlists").select("*").eq("user_id", user.id).maybeSingle<Wishlist>(),
    supabase.from("wishlist_items").select("*").eq("user_id", user.id).order("priority").order("position").order("created_at"),
  ]);

  const list = (items ?? []) as WishlistItem[];
  const paths = list.map((i) => i.image_path).filter((p): p is string => Boolean(p));
  const { data: signed } = paths.length ? await supabase.storage.from("wishlist-images").createSignedUrls(paths, 3600) : { data: [] };
  const urls = Object.fromEntries((signed ?? []).filter((s) => s.signedUrl).map((s) => [s.path!, s.signedUrl]));

  return (
    <div className="space-y-10">
      <header className="flex flex-col justify-between gap-5 lg:flex-row lg:items-end">
        <div>
          <p className="eyebrow mb-3">Your wishlist</p>
          <h1 className="font-display text-4xl font-[350] tracking-tight text-snow sm:text-5xl">
            Help your Santa <em className="text-gold-sheen italic">get it right.</em>
          </h1>
          <p className="mt-3 max-w-xl text-frost">Ideas, links, inspiration and the little details that make a gift feel personal.</p>
        </div>
        <p className="flex max-w-sm items-start gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4 text-sm text-mist">
          <Lock className="mt-0.5 size-4 shrink-0 text-gold-300" aria-hidden="true" />
          Private: only the person who draws you (after their reveal) and the site administrators can see it.
        </p>
      </header>
      <WishlistEditor userId={user.id} wishlist={wishlist ?? null} items={list.map((i) => ({ ...i, image_url: i.image_path ? (urls[i.image_path] ?? null) : null }))} />
    </div>
  );
}
