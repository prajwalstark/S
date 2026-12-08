# Secret Santa — The Magic of Giving

A cinematic Secret Santa platform: a scroll-driven 3D winter world on the front, a private, secure gift exchange behind it, and an administrator control center at `/admin`.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Three.js / React Three Fiber / Drei · GSAP ScrollTrigger + Lenis · Framer Motion · Lottie · Supabase (Postgres, Auth, Storage, RLS) · Resend · Zod · React Hook Form · Lucide.

---

## 1. Getting started

```bash
npm install
cp .env.example .env.local   # fill in your Supabase + Resend values
npm run dev
```

Without Supabase values the marketing site, 3D story and public pages still run; sign-in and data features show a "not configured" notice.

### Supabase

1. Create a Supabase project. In **Authentication → URL configuration** set the Site URL to `NEXT_PUBLIC_SITE_URL` and add `<site>/auth/confirm` to the redirect allow-list.
2. Apply the schema (four migrations in `supabase/migrations`: core schema, security/RLS, functions, storage):
   ```bash
   npx supabase init          # once, keeps the existing migrations folder
   npx supabase link --project-ref <your-ref>
   npx supabase db push
   ```
3. Keep **TOTP MFA** enabled (default) so administrators can turn on two-factor authentication.
4. Create the first administrator from a trusted machine. The password is read from a hidden prompt and goes straight to Supabase Auth:
   ```bash
   npm run admin:bootstrap -- --email you@example.com --name "Your Name"
   ```
   Then sign in at `/admin/login` and enable two-factor authentication under **Settings**.

### Environment variables

| Variable | Where | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | browser + server | Supabase project (RLS applies) |
| `NEXT_PUBLIC_SITE_URL` | browser + server | Absolute links in emails and auth redirects |
| `SUPABASE_SECRET_KEY` (or `SUPABASE_SERVICE_ROLE_KEY`) | **server only** | Auth admin API, server-side draws, rate limiting, audit writes |
| `RESEND_API_KEY`, `EMAIL_FROM` | server only | Invitations, "names drawn", reminders (optional) |
| `CRON_SECRET` | server only | Bearer token for `/api/cron/reminders` (Vercel Cron, see `vercel.json`) |
| `GUEST_EMAIL_DOMAIN` | server only | Placeholder domain for username-only guest accounts (never emailed) |

`src/server/env.ts` imports `server-only`, so a secret can't be bundled into client code by accident.

---

## 2. Architecture

```
src/
  app/
    page.tsx                 landing: hero → 7-scene scroll story → how it works → features → footer
    (auth)/                  login (email or guest username), signup, forgot/reset, forced password change
    (app)/                   signed-in app: dashboard, events/new (wizard), events/[id], reveal, wishlist, account
    (public)/                invite/[token], join, join/[code], privacy
    admin/login              admin sign-in (+ TOTP step)
    admin/(console)/         control center: overview, events, participants, assignments, accounts,
                             guests, administrators, activity, settings
    admin/_actions/          admin server actions (auth, accounts, assignments)
    api/cron/reminders       daily reminder job
  components/
    three/                   R3F world (see §3)
    landing/                 orchestration, captions, chapter rail, fallback story, how-it-works, features
    events/ reveal/ wishlist/ invite/ admin/ auth/ ui/ site/
  lib/
    assignments/engine.ts    draw + validation (pure, unit-tested)
    validation/              Zod schemas shared by forms and server actions
  server/                    server-only: auth gates, audit, rate limiting, email, notifications, admin read models
supabase/
  migrations/                schema, RLS, SECURITY DEFINER RPCs, storage policies
  tests/security.test.sql    database security suite (runs as anon/authenticated/service_role)
```

**Data flow.** Pages read through the user's Supabase session, so Row Level Security decides what comes back. Mutations are server actions that validate with Zod, re-check authorization, and call SQL functions that check permissions again inside the database. The service-role client is used only on the server, only after authorization, and only where it's genuinely needed.

---

## 3. The cinematic experience

One scroll value `p ∈ [0, 1]` (GSAP ScrollTrigger over a pinned 1000vh story, smoothed by Lenis and a damped ticker) drives everything. Every 3D object is a pure function of `p`, so the story scrubs cleanly forwards and backwards. Ranges live in `src/components/three/timeline.ts`:

| Scene | Range | What happens |
| --- | --- | --- |
| Hero | 0 – 0.10 | Night village, giant tree, forest, falling snow; headline and CTAs |
| 1 · The Wish | 0.17 – 0.28 | A present floats in the dark |
| 2 · The Anticipation | 0.28 – 0.40 | It turns; golden particles orbit |
| 3 · The Reveal | 0.40 – 0.52 | Wrapping unfolds around a glowing ornament, light flash |
| 4 · The Journey | 0.548 – 0.69 | Camera travels the lantern-lit forest path |
| 5 · The Gathering | 0.69 – 0.80 | The tree lights up one by one |
| 6 · The Exchange | 0.80 – 0.90 | Gifts rise and float |
| 7 · Your Turn | 0.90 – 1 | Into the golden gift; final CTA |

- **Quality tiers.** WebGL capability, renderer, cores, memory and pointer type pick `high` / `medium` / `low`: DPR, snow count, forest density, shadows and post-processing (bloom, depth of field, vignette) scale down. Override with `?quality=high|medium|low|fallback`.
- **Fallback.** No WebGL, a software renderer, or Save-Data → cross-faded, pre-rendered stills (`public/story/frame-XX.jpg`) with Ken Burns motion and CSS snow, driven by the same scroll value. Re-render them with `npm run render:fallback` against a running server.
- **Reduced motion.** Smoothing is shortened, ambient motion stops, and captions stay readable. A "Skip the story" link jumps to the content.
- **Loading.** The 3D bundle loads lazily (`ssr: false`) and only while the story is on screen; a poster frame shows first.

---

## 4. Security model

| Requirement | How it's enforced |
| --- | --- |
| Admin panel isn't protected by a hidden URL | Every `/admin` page and action calls `requireAdmin()` / `assertAdmin()` on the server, which asks the database `is_admin()`. Admin RPCs re-check `is_admin()` themselves. The proxy only refreshes sessions. |
| Optional MFA | `is_admin()` requires `aal2` whenever the admin has a verified TOTP factor; admin sign-in adds the code step. |
| Rate limiting | Per-identifier + per-IP sliding windows in Postgres; the admin sign-in **fails closed** if the limiter is unavailable. |
| No secrets in the browser | Secret key read only in `server-only` modules; CSP and headers in `next.config.ts`. |
| Passwords | Created and changed only through Supabase Auth (hashed). Never logged, stored, returned or displayed. Admins can only *set* a temporary password, which forces a change at next sign-in. |
| Accounts created server-side | `auth.admin.createUser` in server actions after `assertAdmin()`; role comes from `app_metadata` (service-role-only). |
| No role self-elevation | `user_roles` has no client write grants; `profiles` updates are limited to `full_name`, `avatar_url`, `bio` by column grants; role/status changes go through audited admin RPCs that refuse self-demotion and keep one active admin. |
| Only admins see the full mapping | `assignments` / `assignment_history` RLS: admins only. Participants get exactly one recipient through `reveal_my_assignment()`, only for themselves, and organizers never see who gives to whom. |
| Master override is private until published | Staged overrides live in `draft_receiver_id`; participant RPCs read only the published `receiver_id`. Publishing re-validates the complete mapping in one transaction and can notify only the affected givers (without naming recipients). |
| Wishlist privacy | Readable by owner, their revealed Santa and admins (`can_view_wishlist`). Images live in a private bucket, one folder per user, served by short-lived signed URLs. |
| Audit | Append-only `audit_logs` (trigger blocks update/delete), written by RPCs and server actions with actor, IP and user agent. |

---

## 5. Tests

```bash
npm run typecheck
npm run lint
npm test                    # unit: assignment engine, dates, helpers
npm run test:db             # database security suite (needs a local Postgres: PGHOST/PGPORT/PGUSER)
npm run build && npm run test:e2e   # Playwright: public flows and access boundaries
```

`npm run test:db` creates a throwaway database, installs small auth/storage shims, applies every migration, and runs `supabase/tests/security.test.sql` as `anon`, `authenticated` and `service_role`, exactly as PostgREST would.

### Acceptance checklist

| Acceptance criterion | Verified by |
| --- | --- |
| Non-admins can't open `/admin` or call admin functions | e2e `admin control center…`; SQL §9–10 (`require_admin` on every admin RPC) |
| Participants see only their own recipient; never the full mapping | SQL §6 |
| Draws: everyone gives once and receives once, nobody draws themselves, exclusions respected | unit `engine.test.ts`; SQL §5, §10 (`assert_valid_mapping`) |
| Admin edit with automatic swap; invalid edits rejected and nothing changes | unit `reassignWithSwap`; SQL §10 |
| Staged overrides invisible to participants until published | SQL §10 |
| Locked assignments survive regeneration and can't be edited | unit (locked draws); SQL §10 Locks |
| Users can't elevate their role or change their status | SQL §2 |
| Guests are blocked from creating exchanges | SQL §2 |
| Admin-created guest signs in with username and must change the temporary password | `signInAction` + `requireUser` gate (forced `/change-password`); manual check below |
| Deactivated accounts can't sign in or keep using a session | `admin_set_account_status` + Auth ban; `requireUser` signs them out; SQL §10 Accounts |
| Wishlists visible only to owner, revealed Santa and admins; storage folders isolated | SQL §7 |
| Audit log is append-only | SQL §11 |
| Login rate limiting | SQL §12 |
| Reminder endpoint requires its secret; GET `/signout` can't be abused | e2e `hardening` |

**Manual check with a real project:** create a guest in **Admin → Guest Accounts**, sign in at `/login` (Guest username tab) with the temporary password, set a new one, and you land on the guest's dashboard with their assigned exchange.

---

## 6. Deploying

Vercel works out of the box: set the environment variables, deploy, and the cron in `vercel.json` calls `/api/cron/reminders` daily (Vercel sends `Authorization: Bearer $CRON_SECRET`). Any Node host works too; call the endpoint daily with that header.
