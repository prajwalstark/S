import "server-only";

import type { PostgrestError } from "@supabase/supabase-js";
import { z } from "zod";
import { AuthorizationError } from "./auth";

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export const ok = <T = undefined>(data?: T, message?: string): ActionResult<T> => ({ ok: true, data: data as T, message });
export const fail = (error: string, fieldErrors?: Record<string, string>): ActionResult<never> => ({ ok: false, error, fieldErrors });

/** Zod issues → `{ "path.to.field": "message" }`. */
export function zodFieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_form";
    out[key] ??= issue.message;
  }
  return out;
}

export function parse<S extends z.ZodType>(schema: S, input: unknown): { ok: true; data: z.infer<S> } | { ok: false; result: ActionResult<never> } {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { ok: true, data: parsed.data };
  return { ok: false, result: fail("Please check the highlighted fields.", zodFieldErrors(parsed.error)) };
}

/**
 * Turns database errors into messages that are safe to show. Our RPCs raise
 * human-readable messages with specific SQLSTATEs; anything else is generic.
 */
export function dbErrorMessage(error: Pick<PostgrestError, "code" | "message"> | null | undefined, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;
  switch (error.code) {
    case "42501": // insufficient_privilege (raised by our guards and by RLS)
      return /row-level security/i.test(error.message) ? "You don't have permission to do that." : error.message;
    case "22023": // invalid_parameter_value (validation in RPCs)
    case "P0001": // raise exception
    case "P0002": // no_data_found
    case "55000": // object_not_in_prerequisite_state
    case "23514": // check_violation
      return error.message;
    case "23505":
      return "That already exists.";
    case "23503":
      return "A related record no longer exists. Refresh and try again.";
    case "PGRST116":
      return "Not found.";
    default:
      return fallback;
  }
}

/** Wraps a server action body: authorization errors and unexpected failures become safe results. */
export async function guarded<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AuthorizationError) return fail(error.message);
    // Re-throw Next.js control flow (redirect / notFound).
    if (error && typeof error === "object" && "digest" in error && typeof (error as { digest: unknown }).digest === "string") {
      const digest = (error as { digest: string }).digest;
      if (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK")) throw error;
    }
    console.error("[action] unexpected error:", error instanceof Error ? error.message : error);
    return fail("Something went wrong. Please try again.");
  }
}

/** Only allow same-site relative redirects. */
export function safeNext(next: unknown, fallback = "/dashboard") {
  if (typeof next !== "string" || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
