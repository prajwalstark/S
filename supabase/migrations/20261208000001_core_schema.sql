-- ════════════════════════════════════════════════════════════════════════════
-- Secret Santa — The Magic of Giving
-- 0001 · Core schema: types, tables, constraints, indexes, triggers
-- ════════════════════════════════════════════════════════════════════════════

-- ─── Types ──────────────────────────────────────────────────────────────────
create type public.app_role as enum ('admin', 'participant', 'guest');
create type public.account_status as enum ('active', 'deactivated');
create type public.event_status as enum ('planning', 'drawn', 'completed', 'archived');
create type public.participant_status as enum ('pending', 'joined', 'declined');
create type public.invitation_status as enum ('pending', 'sent', 'accepted', 'revoked', 'failed');

-- Random URL-safe token (128+ bits of entropy) without requiring pgcrypto.
create or replace function public.random_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ─── Profiles ───────────────────────────────────────────────────────────────
-- One row per auth user. Visible to the user themself and administrators only.
create table public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  full_name            text not null default '' check (char_length(full_name) <= 120),
  username             text check (username ~ '^[a-z0-9][a-z0-9._-]{2,31}$'),
  email                text,
  avatar_url           text check (avatar_url is null or avatar_url ~* '^https?://'),
  bio                  text check (char_length(bio) <= 500),
  status               public.account_status not null default 'active',
  must_change_password boolean not null default false,
  last_login_at        timestamptz,
  created_by           uuid references auth.users (id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create unique index profiles_username_key on public.profiles (lower(username)) where username is not null;
create index profiles_email_idx on public.profiles (lower(email));
create index profiles_status_idx on public.profiles (status);
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ─── Roles ──────────────────────────────────────────────────────────────────
-- Exactly one account type per user. Only the service role / admin RPCs write here.
create table public.user_roles (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  role       public.app_role not null default 'participant',
  granted_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index user_roles_role_idx on public.user_roles (role);
create trigger user_roles_touch before update on public.user_roles
  for each row execute function public.touch_updated_at();

-- ─── Events ─────────────────────────────────────────────────────────────────
create table public.events (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (char_length(btrim(name)) between 2 and 120),
  description         text check (char_length(description) <= 2000),
  rules               text check (char_length(rules) <= 4000),
  organizer_id        uuid references public.profiles (id) on delete set null,
  organizer_name      text not null check (char_length(btrim(organizer_name)) between 1 and 120),
  exchange_at         timestamptz not null,
  timezone            text not null default 'UTC',
  budget_min          numeric(10, 2) not null default 0 check (budget_min >= 0),
  budget_max          numeric(10, 2) not null check (budget_max > 0),
  currency            char(3) not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  invite_code         text not null unique default public.random_token(),
  registration_open   boolean not null default true,
  status              public.event_status not null default 'planning',
  assignments_locked  boolean not null default false,
  drawn_at            timestamptz,
  archived_at         timestamptz,
  reminder_7d_sent_at timestamptz,
  reminder_1d_sent_at timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint events_budget_range check (budget_max >= budget_min)
);
create index events_organizer_idx on public.events (organizer_id);
create index events_exchange_idx on public.events (exchange_at);
create index events_status_idx on public.events (status);
create trigger events_touch before update on public.events
  for each row execute function public.touch_updated_at();

-- ─── Participants ───────────────────────────────────────────────────────────
-- A seat in an exchange. May exist before a user claims it (user_id null).
-- Emails live in `invitations`, visible to organizers/admins only.
create table public.event_participants (
  id           uuid primary key default gen_random_uuid(),
  event_id     uuid not null references public.events (id) on delete cascade,
  user_id      uuid references public.profiles (id) on delete set null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 80),
  status       public.participant_status not null default 'pending',
  is_organizer boolean not null default false,
  joined_at    timestamptz,
  revealed_at  timestamptz,
  added_by     uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  constraint event_participants_id_event_key unique (id, event_id),
  constraint event_participants_event_user_key unique (event_id, user_id),
  constraint event_participants_joined_has_user check (status <> 'joined' or user_id is not null)
);
create index event_participants_event_idx on public.event_participants (event_id);
create index event_participants_user_idx on public.event_participants (user_id);

-- ─── Exclusions ─────────────────────────────────────────────────────────────
-- Undirected: neither person may draw the other.
create table public.event_exclusions (
  id            uuid primary key default gen_random_uuid(),
  event_id      uuid not null references public.events (id) on delete cascade,
  participant_a uuid not null,
  participant_b uuid not null,
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint event_exclusions_distinct check (participant_a <> participant_b),
  constraint event_exclusions_a_fk foreign key (participant_a, event_id)
    references public.event_participants (id, event_id) on delete cascade,
  constraint event_exclusions_b_fk foreign key (participant_b, event_id)
    references public.event_participants (id, event_id) on delete cascade
);
create unique index event_exclusions_pair_key
  on public.event_exclusions (event_id, least(participant_a, participant_b), greatest(participant_a, participant_b));

-- ─── Assignments ────────────────────────────────────────────────────────────
-- receiver_id       → the PUBLISHED recipient (what the giver sees).
-- draft_receiver_id → a staged Master-Admin override, invisible to participants
--                     until an administrator publishes it.
create table public.assignments (
  id                uuid primary key default gen_random_uuid(),
  event_id          uuid not null references public.events (id) on delete cascade,
  giver_id          uuid not null,
  receiver_id       uuid not null,
  draft_receiver_id uuid,
  draft_reason      text,
  draft_by          uuid references auth.users (id) on delete set null,
  draft_at          timestamptz,
  locked            boolean not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint assignments_giver_fk foreign key (giver_id, event_id)
    references public.event_participants (id, event_id) on delete cascade,
  constraint assignments_receiver_fk foreign key (receiver_id, event_id)
    references public.event_participants (id, event_id) on delete cascade,
  constraint assignments_draft_fk foreign key (draft_receiver_id, event_id)
    references public.event_participants (id, event_id) on delete cascade,
  constraint assignments_no_self check (giver_id <> receiver_id),
  constraint assignments_no_self_draft check (draft_receiver_id is null or draft_receiver_id <> giver_id),
  constraint assignments_giver_key unique (event_id, giver_id),
  -- Deferred so that swaps/cycle rewrites inside one transaction are legal.
  constraint assignments_receiver_key unique (event_id, receiver_id) deferrable initially deferred
);
create index assignments_event_idx on public.assignments (event_id);
create index assignments_receiver_idx on public.assignments (receiver_id);
create trigger assignments_touch before update on public.assignments
  for each row execute function public.touch_updated_at();

-- Every change to who-gives-to-whom, with name snapshots so history survives deletes.
create table public.assignment_history (
  id                     bigint generated always as identity primary key,
  event_id               uuid not null references public.events (id) on delete cascade,
  giver_id               uuid,
  giver_name             text,
  previous_receiver_id   uuid,
  previous_receiver_name text,
  new_receiver_id        uuid,
  new_receiver_name      text,
  change_type            text not null check (change_type in (
                           'generated', 'regenerated', 'manual_edit', 'override_staged',
                           'override_published', 'override_discarded', 'locked', 'unlocked', 'reset')),
  published              boolean not null default true,
  reason                 text,
  actor_id               uuid references auth.users (id) on delete set null,
  created_at             timestamptz not null default now()
);
create index assignment_history_event_idx on public.assignment_history (event_id, created_at desc);

-- ─── Wishlists ──────────────────────────────────────────────────────────────
create table public.wishlists (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null unique references public.profiles (id) on delete cascade,
  headline        text check (char_length(headline) <= 160),
  interests       text[] not null default '{}' check (cardinality(interests) <= 30),
  favorite_colors text check (char_length(favorite_colors) <= 200),
  dislikes        text check (char_length(dislikes) <= 1000),
  allergies       text check (char_length(allergies) <= 500),
  notes           text check (char_length(notes) <= 2000),
  sizes           jsonb not null default '{}'::jsonb check (jsonb_typeof(sizes) = 'object'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create trigger wishlists_touch before update on public.wishlists
  for each row execute function public.touch_updated_at();

create table public.wishlist_items (
  id           uuid primary key default gen_random_uuid(),
  wishlist_id  uuid not null references public.wishlists (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  title        text not null check (char_length(btrim(title)) between 1 and 140),
  description  text check (char_length(description) <= 1000),
  url          text check (url is null or (url ~* '^https?://' and char_length(url) <= 2048)),
  image_path   text check (image_path is null or char_length(image_path) <= 512),
  priority     smallint not null default 2 check (priority between 1 and 3),
  position     integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index wishlist_items_wishlist_idx on public.wishlist_items (wishlist_id, position);
create index wishlist_items_user_idx on public.wishlist_items (user_id);
create trigger wishlist_items_touch before update on public.wishlist_items
  for each row execute function public.touch_updated_at();

-- Keep wishlist_items.user_id consistent with its wishlist (prevents spoofing).
create or replace function public.wishlist_items_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select w.user_id into new.user_id from public.wishlists w where w.id = new.wishlist_id;
  if new.user_id is null then
    raise exception 'Wishlist not found' using errcode = 'foreign_key_violation';
  end if;
  -- Images may only come from the owner's own storage folder.
  if new.image_path is not null and split_part(new.image_path, '/', 1) <> new.user_id::text then
    raise exception 'Images must be uploaded to your own wishlist folder.' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;
create trigger wishlist_items_set_owner before insert or update of wishlist_id, image_path on public.wishlist_items
  for each row execute function public.wishlist_items_owner();

-- ─── Invitations ────────────────────────────────────────────────────────────
-- One personal invitation per participant seat. The token is the secret.
create table public.invitations (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references public.events (id) on delete cascade,
  participant_id uuid not null unique,
  email          text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  token          text not null unique default public.random_token(),
  status         public.invitation_status not null default 'pending',
  send_count     integer not null default 0,
  last_sent_at   timestamptz,
  accepted_at    timestamptz,
  last_error     text,
  expires_at     timestamptz not null default (now() + interval '60 days'),
  created_by     uuid references auth.users (id) on delete set null,
  created_at     timestamptz not null default now(),
  constraint invitations_participant_fk foreign key (participant_id, event_id)
    references public.event_participants (id, event_id) on delete cascade
);
create index invitations_event_idx on public.invitations (event_id);
create unique index invitations_event_email_key on public.invitations (event_id, lower(email)) where email is not null;

-- ─── Audit log ──────────────────────────────────────────────────────────────
-- Append-only. No FKs so the trail survives deletion of the records it describes.
create table public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid,
  actor_email  text,
  actor_role   text,
  action       text not null,
  entity_type  text not null,
  entity_id    text,
  event_id     uuid,
  details      jsonb not null default '{}'::jsonb,
  reason       text,
  ip_address   text,
  user_agent   text,
  created_at   timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_action_idx on public.audit_logs (action);
create index audit_logs_actor_idx on public.audit_logs (actor_id);
create index audit_logs_event_idx on public.audit_logs (event_id);

create or replace function public.audit_logs_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_logs is append-only' using errcode = 'insufficient_privilege';
end;
$$;
create trigger audit_logs_no_update before update or delete on public.audit_logs
  for each row execute function public.audit_logs_immutable();

-- ─── Login attempts (rate limiting) ─────────────────────────────────────────
create table public.login_attempts (
  id         bigint generated always as identity primary key,
  identifier text not null,
  ip_address text,
  scope      text not null default 'user' check (scope in ('user', 'guest', 'admin', 'reset')),
  success    boolean not null,
  created_at timestamptz not null default now()
);
create index login_attempts_identifier_idx on public.login_attempts (identifier, created_at desc);
create index login_attempts_ip_idx on public.login_attempts (ip_address, created_at desc);

-- ─── Auth → profile sync ────────────────────────────────────────────────────
-- Role/username/must_change_password come ONLY from app_metadata, which end users
-- cannot write. user_metadata (user-controlled) only supplies a display name.
-- Attach unclaimed seats whose invitation was addressed to a verified email.
create or replace function public.link_pending_seats(p_user uuid, p_email text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.event_participants p
     set user_id = p_user
    from public.invitations i
   where i.participant_id = p.id
     and lower(i.email) = lower(p_email)
     and i.status in ('pending', 'sent')
     and p.user_id is null
     and not exists (
       select 1 from public.event_participants x
        where x.event_id = p.event_id and x.user_id = p_user
     );
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_type text := coalesce(new.raw_app_meta_data ->> 'account_type', 'participant');
  v_role public.app_role;
begin
  v_role := case when v_type in ('admin', 'guest') then v_type::public.app_role else 'participant' end;

  insert into public.profiles (id, full_name, username, email, must_change_password, created_by)
  values (
    new.id,
    left(coalesce(nullif(new.raw_app_meta_data ->> 'full_name', ''), nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(coalesce(new.email, ''), '@', 1)), 120),
    lower(nullif(new.raw_app_meta_data ->> 'username', '')),
    lower(new.email),
    coalesce((new.raw_app_meta_data ->> 'must_change_password')::boolean, false),
    nullif(new.raw_app_meta_data ->> 'created_by', '')::uuid
  );

  insert into public.user_roles (user_id, role, granted_by)
  values (new.id, v_role, nullif(new.raw_app_meta_data ->> 'created_by', '')::uuid);

  insert into public.wishlists (user_id) values (new.id);

  -- Auto-link seats reserved for this address — only once the address is verified.
  if new.email is not null and new.email_confirmed_at is not null then
    perform public.link_pending_seats(new.id, new.email);
  end if;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_auth_user_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
     set email = lower(new.email),
         last_login_at = coalesce(new.last_sign_in_at, last_login_at)
   where id = new.id
     and (email is distinct from lower(new.email) or last_login_at is distinct from coalesce(new.last_sign_in_at, last_login_at));

  if new.email is not null and new.email_confirmed_at is not null
     and (old.email_confirmed_at is null or old.email is distinct from new.email) then
    perform public.link_pending_seats(new.id, new.email);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_updated
  after update of email, last_sign_in_at, email_confirmed_at on auth.users
  for each row execute function public.handle_auth_user_updated();
