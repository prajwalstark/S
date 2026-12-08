import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

async function signOut(request: NextRequest) {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  const reason = request.nextUrl.searchParams.get("reason");
  const admin = request.nextUrl.searchParams.get("to") === "admin";
  const target = new URL(admin ? "/admin/login" : "/login", request.nextUrl.origin);
  if (reason === "deactivated") target.searchParams.set("error", "deactivated");
  else target.searchParams.set("signed_out", "1");
  return NextResponse.redirect(target, { status: 303 });
}

export const POST = signOut;

/**
 * GET is only honoured for forced sign-outs (a deactivated account), so a
 * stray link or image can't sign people out.
 */
export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get("reason") === "deactivated") return signOut(request);
  return NextResponse.redirect(new URL("/", request.nextUrl.origin), { status: 303 });
}
