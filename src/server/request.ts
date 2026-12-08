import "server-only";
import { headers } from "next/headers";

/** Best-effort client IP + user agent for rate limiting and the audit trail. */
export async function getRequestMeta() {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || h.get("x-real-ip") || h.get("cf-connecting-ip") || null;
  return { ip, userAgent: h.get("user-agent") ?? null };
}
