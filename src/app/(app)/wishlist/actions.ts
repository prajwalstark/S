"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { uuidSchema } from "@/lib/validation/common";
import { wishlistDetailsSchema, wishlistItemSchema, type WishlistDetailsInput, type WishlistItemInput } from "@/lib/validation/wishlist";
import { dbErrorMessage, fail, guarded, ok, parse, type ActionResult } from "@/server/actions";
import { requireUser } from "@/server/auth";

export async function saveWishlistDetailsAction(input: WishlistDetailsInput): Promise<ActionResult> {
  return guarded(async () => {
    const user = await requireUser("/wishlist");
    const parsed = parse(wishlistDetailsSchema, input);
    if (!parsed.ok) return parsed.result;
    const v = parsed.data;
    const sizes = Object.fromEntries(Object.entries(v.sizes).filter(([, s]) => s && s.trim()));
    const interests = [...new Set(v.interests.map((i) => i.trim()).filter(Boolean))];
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("wishlists")
      .update({
        headline: v.headline || null,
        interests,
        favorite_colors: v.favoriteColors || null,
        dislikes: v.dislikes || null,
        allergies: v.allergies || null,
        notes: v.notes || null,
        sizes,
      })
      .eq("user_id", user.id);
    if (error) return fail(dbErrorMessage(error));
    revalidatePath("/wishlist");
    return ok(undefined, "Wishlist saved. ✨");
  });
}

export async function saveWishlistItemAction(input: WishlistItemInput): Promise<ActionResult<{ id: string }>> {
  return guarded(async () => {
    const user = await requireUser("/wishlist");
    const parsed = parse(wishlistItemSchema, input);
    if (!parsed.ok) return parsed.result;
    const v = parsed.data;
    if (v.imagePath && !v.imagePath.startsWith(`${user.id}/`)) return fail("That image doesn't belong to your wishlist.");
    const supabase = await createSupabaseServerClient();
    const row = {
      title: v.title,
      description: v.description || null,
      url: v.url || null,
      image_path: v.imagePath ?? null,
      priority: v.priority,
    };

    if (v.id) {
      const { data: before } = await supabase.from("wishlist_items").select("image_path").eq("id", v.id).eq("user_id", user.id).maybeSingle();
      const { error } = await supabase.from("wishlist_items").update(row).eq("id", v.id).eq("user_id", user.id);
      if (error) return fail(dbErrorMessage(error));
      if (before?.image_path && before.image_path !== row.image_path) await supabase.storage.from("wishlist-images").remove([before.image_path]);
      revalidatePath("/wishlist");
      return ok({ id: v.id }, "Wish updated.");
    }

    const { data: wishlist } = await supabase.from("wishlists").select("id").eq("user_id", user.id).single();
    if (!wishlist) return fail("We couldn't find your wishlist. Please refresh.");
    const { count } = await supabase.from("wishlist_items").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    if ((count ?? 0) >= 50) return fail("A wishlist can hold up to 50 wishes.");
    const { data, error } = await supabase
      .from("wishlist_items")
      .insert({ ...row, wishlist_id: wishlist.id, user_id: user.id, position: count ?? 0 })
      .select("id")
      .single();
    if (error || !data) return fail(dbErrorMessage(error));
    revalidatePath("/wishlist");
    return ok({ id: data.id }, "Wish added. 🎁");
  });
}

export async function deleteWishlistItemAction(id: string): Promise<ActionResult> {
  return guarded(async () => {
    const user = await requireUser("/wishlist");
    if (!uuidSchema.safeParse(id).success) return fail("Unknown wish.");
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.from("wishlist_items").delete().eq("id", id).eq("user_id", user.id).select("image_path");
    if (error) return fail(dbErrorMessage(error));
    const path = data?.[0]?.image_path;
    if (path) await supabase.storage.from("wishlist-images").remove([path]);
    revalidatePath("/wishlist");
    return ok(undefined, "Wish removed.");
  });
}
