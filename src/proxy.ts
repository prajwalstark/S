import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";

/** Routes that require a signed-in user (authorization happens server-side too). */
const PROTECTED_PREFIXES = ["/dashboard", "/events", "/wishlist", "/account", "/change-password"];

function matches(path: string, prefix: string) {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * Refreshes the Supabase session cookie on every request and performs an
 * optimistic redirect for signed-out visitors. This is NOT the security
 * boundary: every page, server action and database call re-verifies access.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const path = request.nextUrl.pathname;
  const isAdminArea = matches(path, "/admin") && !matches(path, "/admin/login");

  if (isSupabaseConfigured()) {
    const supabase = createServerClient(publicEnv.supabaseUrl, publicEnv.supabaseAnonKey, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    });

    // getClaims() verifies the JWT signature (and refreshes an expired session).
    const { data } = await supabase.auth.getClaims();
    const signedIn = Boolean(data?.claims?.sub);

    if (!signedIn && (isAdminArea || PROTECTED_PREFIXES.some((p) => matches(path, p)))) {
      const target = request.nextUrl.clone();
      target.pathname = isAdminArea ? "/admin/login" : "/login";
      target.search = "";
      target.searchParams.set("next", path + request.nextUrl.search);
      const redirect = NextResponse.redirect(target);
      for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
      return redirect;
    }
  }

  if (matches(path, "/admin")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    response.headers.set("Cache-Control", "no-store");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots.txt|fallback/|fonts/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|woff2?|json|mp4|glb)$).*)",
  ],
};
