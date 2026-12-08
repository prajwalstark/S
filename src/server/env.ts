import "server-only";

/** Server-only secrets. Importing this from a client component fails the build. */
export const serverEnv = {
  serviceRoleKey: process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? "",
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  emailFrom: process.env.EMAIL_FROM ?? "Secret Santa <santa@example.com>",
  cronSecret: process.env.CRON_SECRET ?? "",
  guestEmailDomain: (process.env.GUEST_EMAIL_DOMAIN ?? "guests.secret-santa.invalid").toLowerCase(),
};

export function isServiceRoleConfigured() {
  return Boolean(serverEnv.serviceRoleKey);
}
