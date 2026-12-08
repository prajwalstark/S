-- ════════════════════════════════════════════════════════════════════════════
-- 0002 · Security: helper predicates, Row Level Security, least-privilege grants
--
-- Principles
--   • Every table has RLS enabled; anon has no table access at all.
--   • Users can never write their own role, status or must_change_password.
--   • The full giver→receiver mapping is readable by administrators only.
--     Participants learn their own recipient through get_my_assignment().
--   • Admin power requires MFA (aal2) whenever the admin has a verified factor.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── Helper predicates (SECURITY DEFINER so they can read through RLS) ──────

create or replace function public.has_role(p_user uuid, p_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.user_roles r
      join public.profiles p on p.id = r.user_id
     where r.user_id = p_user
       and r.role = p_role
       and p.status = 'active'
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role((select auth.uid()), 'admin')
     and (
       coalesce((select auth.jwt()) ->> 'aal', 'aal1') = 'aal2'
       or not exists (
         select 1 from auth.mfa_factors f
          where f.user_id = (select auth.uid()) and f.status = 'verified'
       )
     );
$$;

create or replace function public.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select r.role from public.user_roles r where r.user_id = (select auth.uid());
$$;

create or replace function public.is_active_user(p_user uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
     where p.id = coalesce(p_user, (select auth.uid())) and p.status = 'active'
  );
$$;

create or replace function public.is_event_organizer(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events e
     where e.id = p_event and e.organizer_id = (select auth.uid())
  ) and public.is_active_user();
$$;

create or replace function public.is_event_member(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_participants p
     where p.event_id = p_event
       and p.user_id = (select auth.uid())
       and p.status <> 'declined'
  ) and public.is_active_user();
$$;

create or replace function public.can_manage_event(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or public.is_event_organizer(p_event);
$$;

-- A wishlist is visible to its owner, administrators, and the owner's Secret
-- Santa — only after that Santa has revealed the (published) match.
create or replace function public.can_view_wishlist(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_owner = (select auth.uid())
      or public.is_admin()
      or exists (
        select 1
          from public.assignments a
          join public.event_participants g on g.id = a.giver_id
          join public.event_participants r on r.id = a.receiver_id
          join public.events e on e.id = a.event_id
         where g.user_id = (select auth.uid())
           and r.user_id = p_owner
           and g.revealed_at is not null
           and e.status <> 'archived'
      );
$$;

-- ─── Enable RLS everywhere ──────────────────────────────────────────────────
alter table public.profiles            enable row level security;
alter table public.user_roles          enable row level security;
alter table public.events              enable row level security;
alter table public.event_participants  enable row level security;
alter table public.event_exclusions    enable row level security;
alter table public.assignments         enable row level security;
alter table public.assignment_history  enable row level security;
alter table public.wishlists           enable row level security;
alter table public.wishlist_items      enable row level security;
alter table public.invitations         enable row level security;
alter table public.audit_logs          enable row level security;
alter table public.login_attempts      enable row level security;


-- ─── Policies ───────────────────────────────────────────────────────────────

-- profiles
create policy "profiles: self or admin can read" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
create policy "profiles: self can update safe columns" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- user_roles (read-only for clients)
create policy "user_roles: self or admin can read" on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- events
create policy "events: members, organizer, admin can read" on public.events
  for select to authenticated
  using (
    organizer_id = (select auth.uid())
    or (select public.is_admin())
    or public.is_event_member(id)
  );
create policy "events: organizer or admin can update" on public.events
  for update to authenticated
  using (public.can_manage_event(id) and status <> 'archived')
  with check (public.can_manage_event(id));

-- event_participants
create policy "participants: event members, organizer, admin can read" on public.event_participants
  for select to authenticated
  using (
    (select public.is_admin())
    or public.is_event_organizer(event_id)
    or public.is_event_member(event_id)
  );
create policy "participants: self or manager can rename" on public.event_participants
  for update to authenticated
  using (user_id = (select auth.uid()) or public.can_manage_event(event_id))
  with check (user_id = (select auth.uid()) or public.can_manage_event(event_id));

-- event_exclusions (organizer/admin only)
create policy "exclusions: managers can read" on public.event_exclusions
  for select to authenticated
  using (public.can_manage_event(event_id));

-- assignments + history: administrators only. Nobody else, ever.
create policy "assignments: admins only" on public.assignments
  for select to authenticated
  using ((select public.is_admin()));
create policy "assignment_history: admins only" on public.assignment_history
  for select to authenticated
  using ((select public.is_admin()));

-- wishlists
create policy "wishlists: owner, santa, admin can read" on public.wishlists
  for select to authenticated
  using (public.can_view_wishlist(user_id));
create policy "wishlists: owner can create" on public.wishlists
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "wishlists: owner can update" on public.wishlists
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- wishlist_items (user_id is forced from the parent wishlist by trigger)
create policy "wishlist_items: owner, santa, admin can read" on public.wishlist_items
  for select to authenticated
  using (public.can_view_wishlist(user_id));
create policy "wishlist_items: owner can insert" on public.wishlist_items
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "wishlist_items: owner can update" on public.wishlist_items
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "wishlist_items: owner can delete" on public.wishlist_items
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- invitations (contain emails → managers only)
create policy "invitations: managers can read" on public.invitations
  for select to authenticated
  using (public.can_manage_event(event_id));

-- audit_logs: admins read; nobody writes directly (RPCs / service role only)
create policy "audit_logs: admins can read" on public.audit_logs
  for select to authenticated
  using ((select public.is_admin()));

-- login_attempts: no client policies at all (service role only).

-- ─── Grants: least privilege ────────────────────────────────────────────────
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (full_name, avatar_url, bio) on public.profiles to authenticated;

grant select on public.user_roles to authenticated;

grant select on public.events to authenticated;
grant update (name, description, rules, organizer_name, exchange_at, timezone,
              budget_min, budget_max, currency, registration_open) on public.events to authenticated;

grant select on public.event_participants to authenticated;
grant update (display_name) on public.event_participants to authenticated;

grant select on public.event_exclusions to authenticated;
grant select on public.assignments to authenticated;
grant select on public.assignment_history to authenticated;

grant select, insert on public.wishlists to authenticated;
grant update (headline, interests, favorite_colors, dislikes, allergies, notes, sizes) on public.wishlists to authenticated;

grant select, insert, delete on public.wishlist_items to authenticated;
grant update (title, description, url, image_path, priority, position) on public.wishlist_items to authenticated;

grant select on public.invitations to authenticated;
grant select on public.audit_logs to authenticated;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Helper predicates are used inside policies → callable by authenticated.
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.current_app_role() from public, anon;
revoke execute on function public.is_active_user(uuid) from public, anon;
revoke execute on function public.is_event_organizer(uuid) from public, anon;
revoke execute on function public.is_event_member(uuid) from public, anon;
revoke execute on function public.can_manage_event(uuid) from public, anon;
revoke execute on function public.can_view_wishlist(uuid) from public, anon;
grant execute on function public.is_admin() to authenticated, service_role;
grant execute on function public.current_app_role() to authenticated, service_role;
grant execute on function public.is_active_user(uuid) to authenticated, service_role;
grant execute on function public.is_event_organizer(uuid) to authenticated, service_role;
grant execute on function public.is_event_member(uuid) to authenticated, service_role;
grant execute on function public.can_manage_event(uuid) to authenticated, service_role;
grant execute on function public.can_view_wishlist(uuid) to authenticated, service_role;
grant execute on function public.has_role(uuid, public.app_role) to service_role;

-- Internal trigger/utility functions are not callable by clients.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_auth_user_updated() from public, anon, authenticated;
revoke execute on function public.link_pending_seats(uuid, text) from public, anon, authenticated;
revoke execute on function public.wishlist_items_owner() from public, anon, authenticated;
revoke execute on function public.audit_logs_immutable() from public, anon, authenticated;
