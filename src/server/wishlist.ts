import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { RecipientPayload } from "@/lib/types";

/** Adds short-lived signed URLs for wishlist images (storage RLS checks the viewer is the Santa). */
export async function withImageUrls(recipient: RecipientPayload): Promise<RecipientPayload> {
  const items = recipient.wishlist?.items ?? [];
  const paths = items.map((i) => i.image_path).filter((p): p is string => Boolean(p));
  if (!paths.length || !recipient.wishlist) return recipient;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.storage.from("wishlist-images").createSignedUrls(paths, 60 * 60);
  const urls = new Map((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
  return {
    ...recipient,
    wishlist: { ...recipient.wishlist, items: items.map((i) => ({ ...i, image_url: i.image_path ? (urls.get(i.image_path) ?? null) : null })) },
  };
}
