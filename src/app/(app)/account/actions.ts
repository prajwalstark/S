"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { profileSchema, type ProfileInput } from "@/lib/validation/account";
import { dbErrorMessage, fail, guarded, ok, parse, type ActionResult } from "@/server/actions";
import { requireUser } from "@/server/auth";

/** Only the columns the database lets a user change about themselves (full_name, bio). */
export async function updateProfileAction(input: ProfileInput): Promise<ActionResult> {
  return guarded(async () => {
    const user = await requireUser("/account");
    const parsed = parse(profileSchema, input);
    if (!parsed.ok) return parsed.result;
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase
      .from("profiles")
      .update({ full_name: parsed.data.fullName, bio: parsed.data.bio || null })
      .eq("id", user.id);
    if (error) return fail(dbErrorMessage(error));
    revalidatePath("/", "layout");
    return ok(undefined, "Profile updated.");
  });
}
