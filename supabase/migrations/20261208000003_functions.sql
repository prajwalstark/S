-- ════════════════════════════════════════════════════════════════════════════
-- 0003 · RPCs. Every multi-row change runs inside one function = one transaction,
-- so a failed validation can never leave an exchange half-reassigned.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── Audit ──────────────────────────────────────────────────────────────────
create or replace function public.write_audit(
  p_actor       uuid,
  p_action      text,
  p_entity_type text,
  p_entity_id   text,
  p_event       uuid default null,
  p_details     jsonb default '{}'::jsonb,
  p_reason      text default null,
  p_ip          text default null,
  p_user_agent  text default null
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    bigint;
  v_email text;
  v_role  text;
begin
  select p.email, r.role::text
    into v_email, v_role
    from public.profiles p
    left join public.user_roles r on r.user_id = p.id
   where p.id = p_actor;

  insert into public.audit_logs (actor_id, actor_email, actor_role, action, entity_type, entity_id,
                                 event_id, details, reason, ip_address, user_agent)
  values (p_actor, v_email, v_role, p_action, p_entity_type, p_entity_id,
          p_event, coalesce(p_details, '{}'::jsonb), nullif(btrim(p_reason), ''), p_ip, left(p_user_agent, 300))
  returning id into v_id;
  return v_id;
end;
$$;

-- Event detail edits are audited no matter which path performed them.
create or replace function public.audit_event_changes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_changes jsonb := '{}'::jsonb;
  v_col     text;
begin
  foreach v_col in array array['name', 'description', 'rules', 'organizer_name', 'exchange_at', 'timezone',
                               'budget_min', 'budget_max', 'currency', 'registration_open'] loop
    if (to_jsonb(old) -> v_col) is distinct from (to_jsonb(new) -> v_col) then
      v_changes := v_changes || jsonb_build_object(v_col, jsonb_build_object('from', to_jsonb(old) -> v_col, 'to', to_jsonb(new) -> v_col));
    end if;
  end loop;
  if v_changes <> '{}'::jsonb and (select auth.uid()) is not null then
    perform public.write_audit((select auth.uid()), 'event.updated', 'event', new.id::text, new.id, v_changes);
  end if;
  return new;
end;
$$;
create trigger events_audit after update on public.events
  for each row execute function public.audit_event_changes();

-- ─── Internal guards ────────────────────────────────────────────────────────
create or replace function public.require_user()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'You need to sign in first.' using errcode = '42501';
  end if;
  if not public.is_active_user(v_user) then
    raise exception 'This account is deactivated.' using errcode = '42501';
  end if;
  return v_user;
end;
$$;

create or replace function public.require_admin()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.require_user();
begin
  if not public.is_admin() then
    raise exception 'Administrator access required.' using errcode = '42501';
  end if;
  return v_user;
end;
$$;

create or replace function public.participant_name(p_participant uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select display_name from public.event_participants where id = p_participant;
$$;

-- ─── Assignment validation (authoritative) ──────────────────────────────────
-- p_mapping: [{ "giver": uuid, "receiver": uuid }, ...]
-- Returns human-readable problems; an empty array means the mapping is valid:
--   • every eligible (non-declined) participant gives exactly once
--   • every eligible participant receives exactly once (a permutation)
--   • nobody draws themself (so the permutation is a set of cycles, len ≥ 2)
--   • no excluded pair, in either direction
--   • locked assignments keep their current recipient
create or replace function public.assignment_mapping_errors(p_event uuid, p_mapping jsonb)
returns text[]
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_errors   text[] := '{}';
  v_eligible integer;
  v_msg      text;
  v_g        uuid[];
  v_r        uuid[];
begin
  if p_mapping is null or jsonb_typeof(p_mapping) <> 'array' then
    return array['Assignments must be a list of giver → recipient pairs.'];
  end if;

  select count(*) into v_eligible
    from public.event_participants where event_id = p_event and status <> 'declined';
  if v_eligible < 3 then
    v_errors := v_errors || 'At least 3 participants are needed for a Secret Santa draw.';
  end if;

  select coalesce(array_agg((x ->> 'giver')::uuid order by n), '{}'),
         coalesce(array_agg((x ->> 'receiver')::uuid order by n), '{}')
    into v_g, v_r
    from jsonb_array_elements(p_mapping) with ordinality as t(x, n);

  if exists (select 1 from unnest(v_g, v_r) as m(giver, receiver) where giver is null or receiver is null) then
    v_errors := v_errors || 'Every row needs both a giver and a recipient.';
  end if;

  -- Unknown people (not eligible seats of this event)
  select string_agg(distinct coalesce(public.participant_name(m.id), 'an unknown participant'), ', ')
    into v_msg
    from (select unnest(v_g) as id union select unnest(v_r)) m
   where m.id is not null
     and not exists (select 1 from public.event_participants p
                      where p.id = m.id and p.event_id = p_event and p.status <> 'declined');
  if v_msg is not null then
    v_errors := v_errors || format('Not an active participant of this exchange: %s.', v_msg);
  end if;

  -- Giver duplicates / missing
  select string_agg(public.participant_name(giver), ', ') into v_msg
    from (select giver from unnest(v_g) as giver where giver is not null group by giver having count(*) > 1) d;
  if v_msg is not null then
    v_errors := v_errors || format('Assigned more than one recipient: %s.', v_msg);
  end if;

  select string_agg(p.display_name, ', ' order by p.display_name) into v_msg
    from public.event_participants p
   where p.event_id = p_event and p.status <> 'declined'
     and not exists (select 1 from unnest(v_g, v_r) as m(giver, receiver) where m.giver = p.id);
  if v_msg is not null then
    v_errors := v_errors || format('Has no recipient: %s.', v_msg);
  end if;

  -- Receiver duplicates / missing
  select string_agg(public.participant_name(receiver), ', ') into v_msg
    from (select receiver from unnest(v_r) as receiver where receiver is not null group by receiver having count(*) > 1) d;
  if v_msg is not null then
    v_errors := v_errors || format('Would receive more than one gift: %s.', v_msg);
  end if;

  select string_agg(p.display_name, ', ' order by p.display_name) into v_msg
    from public.event_participants p
   where p.event_id = p_event and p.status <> 'declined'
     and not exists (select 1 from unnest(v_g, v_r) as m(giver, receiver) where m.receiver = p.id);
  if v_msg is not null then
    v_errors := v_errors || format('Would not receive a gift: %s.', v_msg);
  end if;

  -- Self assignment
  select string_agg(public.participant_name(giver), ', ') into v_msg
    from unnest(v_g, v_r) as m(giver, receiver) where giver = receiver;
  if v_msg is not null then
    v_errors := v_errors || format('Cannot be their own Secret Santa: %s.', v_msg);
  end if;

  -- Exclusions (undirected)
  select string_agg(format('%s ↔ %s', public.participant_name(e.participant_a), public.participant_name(e.participant_b)), ', ')
    into v_msg
    from public.event_exclusions e
   where e.event_id = p_event
     and exists (select 1 from unnest(v_g, v_r) as m(giver, receiver)
                  where (m.giver = e.participant_a and m.receiver = e.participant_b)
                     or (m.giver = e.participant_b and m.receiver = e.participant_a));
  if v_msg is not null then
    v_errors := v_errors || format('Excluded pairs cannot draw each other: %s.', v_msg);
  end if;

  -- Locked rows must keep their effective recipient
  select string_agg(public.participant_name(a.giver_id), ', ') into v_msg
    from public.assignments a
    join unnest(v_g, v_r) as m(giver, receiver) on m.giver = a.giver_id
   where a.event_id = p_event and a.locked
     and m.receiver is distinct from coalesce(a.draft_receiver_id, a.receiver_id);
  if v_msg is not null then
    v_errors := v_errors || format('Locked assignments cannot change: %s.', v_msg);
  end if;

  return v_errors;
end;
$$;

create or replace function public.assert_valid_mapping(p_event uuid, p_mapping jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_errors text[] := public.assignment_mapping_errors(p_event, p_mapping);
begin
  if cardinality(v_errors) > 0 then
    raise exception '%', array_to_string(v_errors, ' ')
      using errcode = '22023', hint = 'invalid_assignment';
  end if;
end;
$$;

-- Current effective mapping (published + staged overrides) as JSON.
create or replace function public.effective_mapping(p_event uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('giver', giver_id, 'receiver', coalesce(draft_receiver_id, receiver_id))), '[]'::jsonb)
    from public.assignments where event_id = p_event;
$$;

-- Core writer. Assumes the mapping was validated and the event row is locked.
-- Returns the list of givers whose published recipient changed.
create or replace function public.write_mapping(
  p_event       uuid,
  p_mapping     jsonb,
  p_actor       uuid,
  p_change_type text,
  p_publish     boolean,
  p_reason      text
)
returns uuid[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  r          record;
  v_a        public.assignments%rowtype;
  v_effect   uuid;
  v_draft    uuid;
  v_changed  uuid[] := '{}';
begin
  for r in
    select (x ->> 'giver')::uuid as giver, (x ->> 'receiver')::uuid as receiver
      from jsonb_array_elements(p_mapping) x
  loop
    select * into v_a from public.assignments where event_id = p_event and giver_id = r.giver for update;

    if not found then
      insert into public.assignments (event_id, giver_id, receiver_id)
      values (p_event, r.giver, r.receiver);
      insert into public.assignment_history (event_id, giver_id, giver_name, new_receiver_id, new_receiver_name,
                                             change_type, published, reason, actor_id)
      values (p_event, r.giver, public.participant_name(r.giver), r.receiver, public.participant_name(r.receiver),
              p_change_type, true, p_reason, p_actor);
      v_changed := v_changed || r.giver;
      continue;
    end if;

    v_effect := coalesce(v_a.draft_receiver_id, v_a.receiver_id);

    if p_publish then
      if v_a.receiver_id <> r.receiver then
        update public.assignments
           set receiver_id = r.receiver, draft_receiver_id = null, draft_reason = null, draft_by = null, draft_at = null
         where id = v_a.id;
        -- The giver experiences a fresh reveal of their new match.
        update public.event_participants set revealed_at = null where id = r.giver;
        insert into public.assignment_history (event_id, giver_id, giver_name, previous_receiver_id, previous_receiver_name,
                                               new_receiver_id, new_receiver_name, change_type, published, reason, actor_id)
        values (p_event, r.giver, public.participant_name(r.giver), v_a.receiver_id, public.participant_name(v_a.receiver_id),
                r.receiver, public.participant_name(r.receiver), p_change_type, true, p_reason, p_actor);
        v_changed := v_changed || r.giver;
      elsif v_a.draft_receiver_id is not null then
        update public.assignments
           set draft_receiver_id = null, draft_reason = null, draft_by = null, draft_at = null
         where id = v_a.id;
        insert into public.assignment_history (event_id, giver_id, giver_name, previous_receiver_id, previous_receiver_name,
                                               new_receiver_id, new_receiver_name, change_type, published, reason, actor_id)
        values (p_event, r.giver, public.participant_name(r.giver), v_a.draft_receiver_id, public.participant_name(v_a.draft_receiver_id),
                r.receiver, public.participant_name(r.receiver), 'override_discarded', false, p_reason, p_actor);
      end if;
    else
      v_draft := case when r.receiver = v_a.receiver_id then null else r.receiver end;
      if v_draft is distinct from v_a.draft_receiver_id then
        update public.assignments
           set draft_receiver_id = v_draft,
               draft_reason = case when v_draft is null then null else p_reason end,
               draft_by = case when v_draft is null then null else p_actor end,
               draft_at = case when v_draft is null then null else now() end
         where id = v_a.id;
        insert into public.assignment_history (event_id, giver_id, giver_name, previous_receiver_id, previous_receiver_name,
                                               new_receiver_id, new_receiver_name, change_type, published, reason, actor_id)
        values (p_event, r.giver, public.participant_name(r.giver), v_effect, public.participant_name(v_effect),
                r.receiver, public.participant_name(r.receiver),
                case when v_draft is null then 'override_discarded' else 'override_staged' end, false, p_reason, p_actor);
      end if;
    end if;
  end loop;

  -- Rows for givers no longer in the draw (e.g. declined seats).
  delete from public.assignments a
   where a.event_id = p_event
     and not exists (select 1 from jsonb_array_elements(p_mapping) x where (x ->> 'giver')::uuid = a.giver_id);

  return v_changed;
end;
$$;

create or replace function public.reset_assignments_internal(p_event uuid, p_actor uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.assignment_history (event_id, giver_id, giver_name, previous_receiver_id, previous_receiver_name,
                                         change_type, published, reason, actor_id)
  select a.event_id, a.giver_id, public.participant_name(a.giver_id), a.receiver_id, public.participant_name(a.receiver_id),
         'reset', true, p_reason, p_actor
    from public.assignments a where a.event_id = p_event;

  delete from public.assignments where event_id = p_event;
  update public.event_participants set revealed_at = null where event_id = p_event;
  update public.events
     set status = 'planning', drawn_at = null, assignments_locked = false
   where id = p_event and status in ('drawn', 'completed');
end;
$$;

-- ─── Event lifecycle ────────────────────────────────────────────────────────
-- p_payload: { name, description, rules, organizer_name, exchange_at, timezone,
--              budget_min, budget_max, currency, registration_open,
--              organizer_participates, participants: [{key, name, email}],
--              exclusions: [[keyA, keyB], ...] }  ("organizer" is the organizer's key)
create or replace function public.create_event(p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user     uuid := public.require_user();
  v_event    uuid;
  v_pid      uuid;
  v_keys     jsonb := '{}'::jsonb;
  v_p        jsonb;
  v_pair     jsonb;
  v_a        uuid;
  v_b        uuid;
  v_exchange timestamptz;
  v_count    integer;
begin
  if public.current_app_role() = 'guest' then
    raise exception 'Guest accounts cannot create exchanges.' using errcode = '42501';
  end if;

  v_exchange := (p_payload ->> 'exchange_at')::timestamptz;
  if v_exchange is null or v_exchange < now() - interval '1 day' then
    raise exception 'Choose an exchange date in the future.' using errcode = '22023';
  end if;

  v_count := jsonb_array_length(coalesce(p_payload -> 'participants', '[]'::jsonb));
  if v_count > 200 then
    raise exception 'An exchange can have at most 200 participants.' using errcode = '22023';
  end if;

  insert into public.events (name, description, rules, organizer_id, organizer_name, exchange_at, timezone,
                             budget_min, budget_max, currency, registration_open)
  values (
    btrim(p_payload ->> 'name'),
    nullif(btrim(p_payload ->> 'description'), ''),
    nullif(btrim(p_payload ->> 'rules'), ''),
    v_user,
    btrim(p_payload ->> 'organizer_name'),
    v_exchange,
    coalesce(nullif(p_payload ->> 'timezone', ''), 'UTC'),
    coalesce((p_payload ->> 'budget_min')::numeric, 0),
    (p_payload ->> 'budget_max')::numeric,
    upper(coalesce(nullif(p_payload ->> 'currency', ''), 'USD')),
    coalesce((p_payload ->> 'registration_open')::boolean, true)
  )
  returning id into v_event;

  if coalesce((p_payload ->> 'organizer_participates')::boolean, true) then
    insert into public.event_participants (event_id, user_id, display_name, status, is_organizer, joined_at, added_by)
    values (v_event, v_user, btrim(p_payload ->> 'organizer_name'), 'joined', true, now(), v_user)
    returning id into v_pid;
    v_keys := v_keys || jsonb_build_object('organizer', v_pid);
  end if;

  for v_p in select * from jsonb_array_elements(coalesce(p_payload -> 'participants', '[]'::jsonb)) loop
    insert into public.event_participants (event_id, display_name, added_by)
    values (v_event, btrim(v_p ->> 'name'), v_user)
    returning id into v_pid;

    insert into public.invitations (event_id, participant_id, email, created_by)
    values (v_event, v_pid, lower(nullif(btrim(v_p ->> 'email'), '')), v_user);

    if nullif(v_p ->> 'key', '') is not null then
      v_keys := v_keys || jsonb_build_object(v_p ->> 'key', v_pid);
    end if;
  end loop;

  for v_pair in select * from jsonb_array_elements(coalesce(p_payload -> 'exclusions', '[]'::jsonb)) loop
    v_a := (v_keys ->> (v_pair ->> 0))::uuid;
    v_b := (v_keys ->> (v_pair ->> 1))::uuid;
    if v_a is null or v_b is null or v_a = v_b then
      raise exception 'An exclusion refers to someone who is not in this exchange.' using errcode = '22023';
    end if;
    insert into public.event_exclusions (event_id, participant_a, participant_b, created_by)
    values (v_event, v_a, v_b, v_user)
    on conflict do nothing;
  end loop;

  perform public.write_audit(v_user, 'event.created', 'event', v_event::text, v_event,
    jsonb_build_object('name', p_payload ->> 'name', 'participants', v_count));
  return v_event;
end;
$$;

create or replace function public.set_event_status(p_event uuid, p_status public.event_status, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := public.require_user();
  v_event public.events%rowtype;
  v_has   boolean;
begin
  if not public.can_manage_event(p_event) then
    raise exception 'Only the organizer or an administrator can change this exchange.' using errcode = '42501';
  end if;
  select * into v_event from public.events where id = p_event for update;
  v_has := exists (select 1 from public.assignments where event_id = p_event);

  if p_status = 'archived' then
    update public.events set status = 'archived', archived_at = now(), registration_open = false where id = p_event;
  elsif p_status = 'completed' then
    if not v_has then
      raise exception 'Draw names before marking the exchange as complete.' using errcode = '55000';
    end if;
    update public.events set status = 'completed', archived_at = null where id = p_event;
  else
    -- Re-opening an archived/completed exchange returns it to its natural state.
    if v_event.status = 'archived' and not public.is_admin() then
      raise exception 'Only an administrator can restore an archived exchange.' using errcode = '42501';
    end if;
    update public.events
       set status = case when v_has then 'drawn'::public.event_status else 'planning'::public.event_status end,
           archived_at = null
     where id = p_event;
  end if;

  perform public.write_audit(v_user, 'event.status_changed', 'event', p_event::text, p_event,
    jsonb_build_object('from', v_event.status, 'to', p_status), p_reason);
end;
$$;

create or replace function public.delete_event(p_event uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := public.require_user();
  v_event public.events%rowtype;
begin
  select * into v_event from public.events where id = p_event for update;
  if not found then
    raise exception 'Exchange not found.' using errcode = 'P0002';
  end if;
  if not public.is_admin() then
    if v_event.organizer_id is distinct from v_user then
      raise exception 'Only the organizer or an administrator can delete this exchange.' using errcode = '42501';
    end if;
    if exists (select 1 from public.event_participants where event_id = p_event and revealed_at is not null) then
      raise exception 'Participants have already revealed their matches — archive the exchange instead.' using errcode = '55000';
    end if;
  end if;
  perform public.write_audit(v_user, 'event.deleted', 'event', p_event::text, p_event,
    jsonb_build_object('name', v_event.name), p_reason);
  delete from public.events where id = p_event;
end;
$$;

-- ─── Participants ───────────────────────────────────────────────────────────
create or replace function public.add_participant(
  p_event uuid,
  p_name  text,
  p_email text default null,
  p_user  uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor    uuid := public.require_user();
  v_event    public.events%rowtype;
  v_pid      uuid;
  v_name     text;
  v_email    text := lower(nullif(btrim(p_email), ''));
begin
  if not public.can_manage_event(p_event) then
    raise exception 'Only the organizer or an administrator can add people.' using errcode = '42501';
  end if;
  select * into v_event from public.events where id = p_event for update;
  if v_event.status = 'archived' then
    raise exception 'This exchange is archived.' using errcode = '55000';
  end if;
  if exists (select 1 from public.assignments where event_id = p_event) then
    raise exception 'Names have already been drawn. Reset the draw before adding people.' using errcode = '55000';
  end if;
  if (select count(*) from public.event_participants where event_id = p_event) >= 200 then
    raise exception 'An exchange can have at most 200 participants.' using errcode = '22023';
  end if;

  if p_user is not null then
    if not public.is_admin() then
      raise exception 'Only administrators can place an account directly into an exchange.' using errcode = '42501';
    end if;
    if exists (select 1 from public.event_participants where event_id = p_event and user_id = p_user) then
      raise exception 'That account is already part of this exchange.' using errcode = '23505';
    end if;
    select coalesce(nullif(btrim(p_name), ''), nullif(p.full_name, ''), p.username), coalesce(v_email, p.email)
      into v_name, v_email
      from public.profiles p where p.id = p_user;
    if v_name is null then
      raise exception 'Account not found.' using errcode = 'P0002';
    end if;
    insert into public.event_participants (event_id, user_id, display_name, status, joined_at, added_by)
    values (p_event, p_user, v_name, 'joined', now(), v_actor)
    returning id into v_pid;
    insert into public.invitations (event_id, participant_id, email, status, accepted_at, created_by)
    values (p_event, v_pid, v_email, 'accepted', now(), v_actor);
  else
    v_name := btrim(p_name);
    insert into public.event_participants (event_id, display_name, added_by)
    values (p_event, v_name, v_actor)
    returning id into v_pid;
    insert into public.invitations (event_id, participant_id, email, created_by)
    values (p_event, v_pid, v_email, v_actor);
  end if;

  perform public.write_audit(v_actor, 'participant.added', 'participant', v_pid::text, p_event,
    jsonb_build_object('name', v_name, 'email', v_email, 'user_id', p_user));
  return v_pid;
end;
$$;

create or replace function public.remove_participant(p_participant uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.require_user();
  v_p     public.event_participants%rowtype;
  v_event public.events%rowtype;
begin
  select * into v_p from public.event_participants where id = p_participant;
  if not found then
    raise exception 'Participant not found.' using errcode = 'P0002';
  end if;
  if not public.can_manage_event(v_p.event_id) then
    raise exception 'Only the organizer or an administrator can remove people.' using errcode = '42501';
  end if;
  select * into v_event from public.events where id = v_p.event_id for update;

  if exists (select 1 from public.assignments where event_id = v_p.event_id) then
    if not public.is_admin() and (
      v_event.assignments_locked
      or exists (select 1 from public.event_participants where event_id = v_p.event_id and revealed_at is not null)
    ) then
      raise exception 'Matches have already been revealed. Ask an administrator to change this exchange.' using errcode = '55000';
    end if;
    perform public.reset_assignments_internal(v_p.event_id, v_actor, format('Draw reset: %s was removed', v_p.display_name));
  end if;

  delete from public.event_participants where id = p_participant;

  perform public.write_audit(v_actor, 'participant.removed', 'participant', p_participant::text, v_p.event_id,
    jsonb_build_object('name', v_p.display_name, 'user_id', v_p.user_id), p_reason);
end;
$$;

-- Replace all exclusion pairs: p_pairs = [[participantA, participantB], ...]
create or replace function public.set_exclusions(p_event uuid, p_pairs jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.require_user();
  v_pair  jsonb;
  v_has   boolean;
begin
  if not public.can_manage_event(p_event) then
    raise exception 'Only the organizer or an administrator can change exclusions.' using errcode = '42501';
  end if;
  perform 1 from public.events where id = p_event for update;
  v_has := exists (select 1 from public.assignments where event_id = p_event);
  if v_has and not public.is_admin() then
    raise exception 'Names have already been drawn. Reset the draw to change exclusions.' using errcode = '55000';
  end if;

  delete from public.event_exclusions where event_id = p_event;
  for v_pair in select * from jsonb_array_elements(coalesce(p_pairs, '[]'::jsonb)) loop
    if (v_pair ->> 0)::uuid = (v_pair ->> 1)::uuid then
      raise exception 'Someone cannot be excluded from themself.' using errcode = '22023';
    end if;
    insert into public.event_exclusions (event_id, participant_a, participant_b, created_by)
    values (p_event, (v_pair ->> 0)::uuid, (v_pair ->> 1)::uuid, v_actor)
    on conflict do nothing;
  end loop;

  -- Existing assignments must still satisfy the new rules (else roll back).
  if v_has then
    perform public.assert_valid_mapping(p_event, public.effective_mapping(p_event));
  end if;

  perform public.write_audit(v_actor, 'exclusions.updated', 'event', p_event::text, p_event,
    jsonb_build_object('pairs', jsonb_array_length(coalesce(p_pairs, '[]'::jsonb))));
end;
$$;

-- ─── Invitations & joining ──────────────────────────────────────────────────
create or replace function public.get_invitation(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'event', jsonb_build_object(
      'name', e.name, 'organizer_name', e.organizer_name, 'exchange_at', e.exchange_at,
      'budget_min', e.budget_min, 'budget_max', e.budget_max, 'currency', e.currency,
      'description', e.description, 'status', e.status),
    'participant', jsonb_build_object('display_name', p.display_name, 'status', p.status),
    'invitation_status', i.status,
    'email_hint', case when i.email is null then null
                       else regexp_replace(i.email, '^(.).*(@.*)$', '\1•••\2') end,
    'expired', i.expires_at < now() or i.status = 'revoked',
    'claimed', p.user_id is not null,
    'claimed_by_me', p.user_id is not null and p.user_id = (select auth.uid()),
    'already_member', exists (select 1 from public.event_participants x
                               where x.event_id = e.id and x.user_id = (select auth.uid()) and x.id <> p.id)
  )
  from public.invitations i
  join public.event_participants p on p.id = i.participant_id
  join public.events e on e.id = i.event_id
  where i.token = p_token and length(p_token) >= 32;
$$;

create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.require_user();
  v_inv  public.invitations%rowtype;
  v_p    public.event_participants%rowtype;
  v_ev   public.events%rowtype;
begin
  select * into v_inv from public.invitations where token = p_token for update;
  if not found or length(p_token) < 32 then
    raise exception 'This invitation link is not valid.' using errcode = 'P0002';
  end if;
  if v_inv.status = 'revoked' or v_inv.expires_at < now() then
    raise exception 'This invitation has expired. Ask the organizer for a new link.' using errcode = '55000';
  end if;
  select * into v_p from public.event_participants where id = v_inv.participant_id for update;
  select * into v_ev from public.events where id = v_inv.event_id;
  if v_ev.status = 'archived' then
    raise exception 'This exchange has been archived.' using errcode = '55000';
  end if;
  if v_p.user_id is not null and v_p.user_id <> v_user then
    raise exception 'This invitation was already claimed by another account.' using errcode = '42501';
  end if;
  if exists (select 1 from public.event_participants where event_id = v_inv.event_id and user_id = v_user and id <> v_p.id) then
    raise exception 'You are already part of this exchange.' using errcode = '23505';
  end if;

  update public.event_participants
     set user_id = v_user, status = 'joined', joined_at = coalesce(joined_at, now())
   where id = v_p.id;
  update public.invitations set status = 'accepted', accepted_at = coalesce(accepted_at, now()) where id = v_inv.id;

  perform public.write_audit(v_user, 'invitation.accepted', 'participant', v_p.id::text, v_inv.event_id,
    jsonb_build_object('name', v_p.display_name));
  return v_inv.event_id;
end;
$$;

-- Allowed without an account: the token itself is the credential.
create or replace function public.decline_invitation(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.invitations%rowtype;
  v_p   public.event_participants%rowtype;
begin
  select * into v_inv from public.invitations where token = p_token for update;
  if not found or length(p_token) < 32 then
    raise exception 'This invitation link is not valid.' using errcode = 'P0002';
  end if;
  select * into v_p from public.event_participants where id = v_inv.participant_id for update;
  if v_p.user_id is not null and v_p.user_id is distinct from (select auth.uid()) then
    raise exception 'This invitation was already claimed by another account.' using errcode = '42501';
  end if;
  if exists (select 1 from public.assignments where event_id = v_inv.event_id) then
    raise exception 'Names have already been drawn — please contact the organizer.' using errcode = '55000';
  end if;
  update public.event_participants set status = 'declined' where id = v_p.id;
  perform public.write_audit((select auth.uid()), 'invitation.declined', 'participant', v_p.id::text, v_inv.event_id,
    jsonb_build_object('name', v_p.display_name));
end;
$$;

create or replace function public.get_event_preview(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'name', e.name, 'organizer_name', e.organizer_name, 'exchange_at', e.exchange_at,
    'budget_min', e.budget_min, 'budget_max', e.budget_max, 'currency', e.currency,
    'description', e.description, 'status', e.status, 'registration_open', e.registration_open,
    'participant_count', (select count(*) from public.event_participants p where p.event_id = e.id and p.status <> 'declined'),
    'is_member', exists (select 1 from public.event_participants p where p.event_id = e.id and p.user_id = (select auth.uid())),
    'event_id', case when exists (select 1 from public.event_participants p where p.event_id = e.id and p.user_id = (select auth.uid()))
                     then e.id end
  )
  from public.events e
  where e.invite_code = p_code and length(p_code) >= 32;
$$;

create or replace function public.join_event(p_code text, p_display_name text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := public.require_user();
  v_event public.events%rowtype;
  v_seat  public.event_participants%rowtype;
  v_name  text;
begin
  select * into v_event from public.events where invite_code = p_code and length(p_code) >= 32 for update;
  if not found then
    raise exception 'This invite link is not valid.' using errcode = 'P0002';
  end if;

  select * into v_seat from public.event_participants where event_id = v_event.id and user_id = v_user;
  if found then
    if v_seat.status = 'joined' then
      return v_event.id;
    end if;
    if v_event.status <> 'planning' and v_seat.status = 'declined' then
      raise exception 'Names have already been drawn for this exchange.' using errcode = '55000';
    end if;
    update public.event_participants set status = 'joined', joined_at = now() where id = v_seat.id;
    update public.invitations set status = 'accepted', accepted_at = now() where participant_id = v_seat.id;
    perform public.write_audit(v_user, 'participant.joined', 'participant', v_seat.id::text, v_event.id, '{}'::jsonb);
    return v_event.id;
  end if;

  if not v_event.registration_open or v_event.status <> 'planning' then
    raise exception 'Registration for this exchange is closed.' using errcode = '55000';
  end if;
  if (select count(*) from public.event_participants where event_id = v_event.id) >= 200 then
    raise exception 'This exchange is full.' using errcode = '22023';
  end if;

  select coalesce(nullif(btrim(p_display_name), ''), nullif(p.full_name, ''), p.username, 'Guest')
    into v_name from public.profiles p where p.id = v_user;

  insert into public.event_participants (event_id, user_id, display_name, status, joined_at, added_by)
  values (v_event.id, v_user, left(v_name, 80), 'joined', now(), v_user)
  returning * into v_seat;

  perform public.write_audit(v_user, 'participant.joined', 'participant', v_seat.id::text, v_event.id,
    jsonb_build_object('name', v_name, 'via', 'share_link'));
  return v_event.id;
end;
$$;

-- Respond to a seat that was linked to this account by verified email.
create or replace function public.respond_to_seat(p_event uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.require_user();
  v_seat public.event_participants%rowtype;
begin
  select * into v_seat from public.event_participants where event_id = p_event and user_id = v_user for update;
  if not found then
    raise exception 'You do not have a seat in this exchange.' using errcode = 'P0002';
  end if;
  if p_accept then
    update public.event_participants set status = 'joined', joined_at = coalesce(joined_at, now()) where id = v_seat.id;
    update public.invitations set status = 'accepted', accepted_at = coalesce(accepted_at, now()) where participant_id = v_seat.id;
  else
    if exists (select 1 from public.assignments where event_id = p_event) then
      raise exception 'Names have already been drawn — please contact the organizer.' using errcode = '55000';
    end if;
    update public.event_participants set status = 'declined' where id = v_seat.id;
  end if;
  perform public.write_audit(v_user, case when p_accept then 'participant.joined' else 'invitation.declined' end,
    'participant', v_seat.id::text, p_event, '{}'::jsonb);
end;
$$;

-- ─── Private reveal ─────────────────────────────────────────────────────────
create or replace function public.recipient_payload(p_participant uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'participant_id', p.id,
    'display_name', p.display_name,
    'has_account', p.user_id is not null,
    'full_name', pr.full_name,
    'avatar_url', pr.avatar_url,
    'bio', pr.bio,
    'wishlist', case when w.id is null then null else jsonb_build_object(
      'headline', w.headline, 'interests', to_jsonb(w.interests), 'favorite_colors', w.favorite_colors,
      'dislikes', w.dislikes, 'allergies', w.allergies, 'notes', w.notes, 'sizes', w.sizes,
      'items', coalesce((
        select jsonb_agg(jsonb_build_object(
                 'id', i.id, 'title', i.title, 'description', i.description, 'url', i.url,
                 'image_path', i.image_path, 'priority', i.priority) order by i.priority, i.position, i.created_at)
          from public.wishlist_items i where i.wishlist_id = w.id), '[]'::jsonb)
    ) end
  )
  from public.event_participants p
  left join public.profiles pr on pr.id = p.user_id
  left join public.wishlists w on w.user_id = p.user_id
  where p.id = p_participant;
$$;

-- Only ever returns the caller's OWN published recipient.
create or replace function public.get_my_assignment(p_event uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_user     uuid := public.require_user();
  v_seat     public.event_participants%rowtype;
  v_receiver uuid;
begin
  select * into v_seat from public.event_participants where event_id = p_event and user_id = v_user;
  if not found then
    return jsonb_build_object('state', 'not_member');
  end if;
  if v_seat.status <> 'joined' then
    return jsonb_build_object('state', 'not_joined', 'seat_status', v_seat.status);
  end if;
  select a.receiver_id into v_receiver from public.assignments a
   where a.event_id = p_event and a.giver_id = v_seat.id;
  if v_receiver is null then
    return jsonb_build_object('state', 'not_drawn');
  end if;
  if v_seat.revealed_at is null then
    return jsonb_build_object('state', 'ready');
  end if;
  return jsonb_build_object('state', 'revealed', 'revealed_at', v_seat.revealed_at,
                            'recipient', public.recipient_payload(v_receiver));
end;
$$;

create or replace function public.reveal_my_assignment(p_event uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.require_user();
  v_seat public.event_participants%rowtype;
begin
  select * into v_seat from public.event_participants
   where event_id = p_event and user_id = v_user and status = 'joined' for update;
  if not found then
    raise exception 'You are not a participant of this exchange.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.assignments where event_id = p_event and giver_id = v_seat.id) then
    raise exception 'Names have not been drawn yet.' using errcode = '55000';
  end if;
  if v_seat.revealed_at is null then
    update public.event_participants set revealed_at = now() where id = v_seat.id;
    perform public.write_audit(v_user, 'assignment.revealed', 'participant', v_seat.id::text, p_event, '{}'::jsonb);
  end if;
  return public.get_my_assignment(p_event);
end;
$$;

-- ─── Drawing names ──────────────────────────────────────────────────────────
-- Organizer draws are computed server-side and applied with the service role, so
-- an organizer can never hand-pick a mapping from the browser.
create or replace function public.apply_draw(p_event uuid, p_mapping jsonb, p_actor uuid, p_mode text default 'generate')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event    public.events%rowtype;
  v_admin    boolean := public.has_role(p_actor, 'admin');
  v_existing integer;
  v_changed  uuid[];
begin
  if p_mode not in ('generate', 'regenerate') then
    raise exception 'Unknown draw mode.' using errcode = '22023';
  end if;
  if not public.is_active_user(p_actor) then
    raise exception 'This account is deactivated.' using errcode = '42501';
  end if;
  select * into v_event from public.events where id = p_event for update;
  if not found then
    raise exception 'Exchange not found.' using errcode = 'P0002';
  end if;
  if not v_admin and v_event.organizer_id is distinct from p_actor then
    raise exception 'Only the organizer can draw names.' using errcode = '42501';
  end if;
  if v_event.status = 'archived' then
    raise exception 'This exchange is archived.' using errcode = '55000';
  end if;

  select count(*) into v_existing from public.assignments where event_id = p_event;
  if p_mode = 'generate' and v_existing > 0 then
    raise exception 'Names have already been drawn.' using errcode = '55000';
  end if;
  if p_mode = 'regenerate' then
    if v_existing = 0 then
      raise exception 'There is no draw to redo yet.' using errcode = '55000';
    end if;
    if not v_admin and (
      v_event.assignments_locked
      or exists (select 1 from public.assignments where event_id = p_event and (locked or draft_receiver_id is not null))
      or exists (select 1 from public.event_participants where event_id = p_event and revealed_at is not null)
    ) then
      raise exception 'Someone has already revealed their match, so the draw can no longer be redone.' using errcode = '55000';
    end if;
  end if;

  perform public.assert_valid_mapping(p_event, p_mapping);
  v_changed := public.write_mapping(p_event, p_mapping, p_actor,
                 case when p_mode = 'generate' then 'generated' else 'regenerated' end, true,
                 case when p_mode = 'generate' then 'Names drawn' else 'Names redrawn' end);
  update public.events set status = 'drawn', drawn_at = now() where id = p_event;

  perform public.write_audit(p_actor, case when p_mode = 'generate' then 'assignment.generated' else 'assignment.regenerated' end,
    'event', p_event::text, p_event, jsonb_build_object('participants', jsonb_array_length(p_mapping)));
  return jsonb_build_object('participants', jsonb_array_length(p_mapping), 'changed_givers', to_jsonb(v_changed));
end;
$$;

create or replace function public.reset_assignments(p_event uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := public.require_user();
  v_event public.events%rowtype;
begin
  if not public.can_manage_event(p_event) then
    raise exception 'Only the organizer or an administrator can reset the draw.' using errcode = '42501';
  end if;
  select * into v_event from public.events where id = p_event for update;
  if not public.is_admin() and (
    v_event.assignments_locked
    or exists (select 1 from public.event_participants where event_id = p_event and revealed_at is not null)
  ) then
    raise exception 'Someone has already revealed their match, so the draw can no longer be reset.' using errcode = '55000';
  end if;
  perform public.reset_assignments_internal(p_event, v_actor, coalesce(nullif(btrim(p_reason), ''), 'Draw reset'));
  perform public.write_audit(v_actor, 'assignment.reset', 'event', p_event::text, p_event, '{}'::jsonb, p_reason);
end;
$$;

-- ─── Administrator: assignment management ───────────────────────────────────
-- Saves a complete giver→receiver mapping. With p_publish = false the changes
-- are staged as private overrides (Master Admin Override): participants keep
-- seeing their current match until an administrator publishes.
create or replace function public.admin_save_assignments(
  p_event   uuid,
  p_mapping jsonb,
  p_reason  text,
  p_publish boolean default false,
  p_kind    text default 'manual'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin    uuid := public.require_admin();
  v_event    public.events%rowtype;
  v_existing integer;
  v_type     text;
  v_changes  jsonb;
  v_changed  uuid[];
begin
  if char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'Please record a reason for this change.' using errcode = '22023';
  end if;
  if p_kind not in ('manual', 'regenerate') then
    raise exception 'Unknown change kind.' using errcode = '22023';
  end if;
  select * into v_event from public.events where id = p_event for update;
  if not found then
    raise exception 'Exchange not found.' using errcode = 'P0002';
  end if;
  if v_event.status = 'archived' then
    raise exception 'Restore this exchange before changing assignments.' using errcode = '55000';
  end if;

  perform public.assert_valid_mapping(p_event, p_mapping);

  select count(*) into v_existing from public.assignments where event_id = p_event;
  if v_existing = 0 then
    p_publish := true;
    v_type := 'generated';
  elsif p_publish then
    v_type := case when p_kind = 'regenerate' then 'regenerated' else 'manual_edit' end;
  else
    v_type := 'override_staged';
  end if;

  -- Snapshot of what changes (relative to the effective mapping) for the audit trail.
  select coalesce(jsonb_agg(jsonb_build_object(
           'giver', public.participant_name(m.giver),
           'previous', public.participant_name(coalesce(a.draft_receiver_id, a.receiver_id)),
           'previous_published', public.participant_name(a.receiver_id),
           'new', public.participant_name(m.receiver))), '[]'::jsonb)
    into v_changes
    from (select (x ->> 'giver')::uuid as giver, (x ->> 'receiver')::uuid as receiver
            from jsonb_array_elements(p_mapping) x) m
    left join public.assignments a on a.event_id = p_event and a.giver_id = m.giver
   where a.id is null
      or m.receiver is distinct from coalesce(a.draft_receiver_id, a.receiver_id)
      or (p_publish and m.receiver is distinct from a.receiver_id);

  v_changed := public.write_mapping(p_event, p_mapping, v_admin, v_type, p_publish, btrim(p_reason));
  update public.events set status = 'drawn', drawn_at = coalesce(drawn_at, now())
   where id = p_event and status = 'planning';

  perform public.write_audit(v_admin,
    case when p_kind = 'regenerate' then 'assignment.regenerated' else 'assignment.changed' end,
    'event', p_event::text, p_event,
    jsonb_build_object('published', p_publish, 'changes', v_changes), btrim(p_reason));

  return jsonb_build_object('published', p_publish, 'changes', jsonb_array_length(v_changes),
                            'changed_givers', to_jsonb(v_changed));
end;
$$;

create or replace function public.admin_publish_overrides(p_event uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin   uuid := public.require_admin();
  v_mapping jsonb;
  v_changed uuid[];
begin
  perform 1 from public.events where id = p_event for update;
  if not exists (select 1 from public.assignments where event_id = p_event and draft_receiver_id is not null) then
    raise exception 'There are no staged overrides to publish.' using errcode = '55000';
  end if;
  v_mapping := public.effective_mapping(p_event);
  perform public.assert_valid_mapping(p_event, v_mapping);
  v_changed := public.write_mapping(p_event, v_mapping, v_admin, 'override_published', true,
                                    coalesce(nullif(btrim(p_reason), ''), 'Staged overrides published'));
  perform public.write_audit(v_admin, 'assignment.override_published', 'event', p_event::text, p_event,
    jsonb_build_object('givers', (select jsonb_agg(public.participant_name(g)) from unnest(v_changed) g)), p_reason);
  return jsonb_build_object('changed_givers', to_jsonb(v_changed));
end;
$$;

create or replace function public.admin_discard_overrides(p_event uuid, p_reason text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin();
  v_count integer;
begin
  perform 1 from public.events where id = p_event for update;
  insert into public.assignment_history (event_id, giver_id, giver_name, previous_receiver_id, previous_receiver_name,
                                         new_receiver_id, new_receiver_name, change_type, published, reason, actor_id)
  select a.event_id, a.giver_id, public.participant_name(a.giver_id), a.draft_receiver_id, public.participant_name(a.draft_receiver_id),
         a.receiver_id, public.participant_name(a.receiver_id), 'override_discarded', false, p_reason, v_admin
    from public.assignments a where a.event_id = p_event and a.draft_receiver_id is not null;
  get diagnostics v_count = row_count;
  update public.assignments set draft_receiver_id = null, draft_reason = null, draft_by = null, draft_at = null
   where event_id = p_event and draft_receiver_id is not null;
  perform public.write_audit(v_admin, 'assignment.override_discarded', 'event', p_event::text, p_event,
    jsonb_build_object('count', v_count), p_reason);
  return v_count;
end;
$$;

-- p_giver null → whole exchange.
create or replace function public.admin_set_assignment_lock(p_event uuid, p_giver uuid, p_locked boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin();
begin
  perform 1 from public.events where id = p_event for update;
  if not exists (select 1 from public.assignments where event_id = p_event and (p_giver is null or giver_id = p_giver)) then
    raise exception 'No assignment to lock.' using errcode = 'P0002';
  end if;

  insert into public.assignment_history (event_id, giver_id, giver_name, previous_receiver_id, previous_receiver_name,
                                         new_receiver_id, new_receiver_name, change_type, published, reason, actor_id)
  select a.event_id, a.giver_id, public.participant_name(a.giver_id), a.receiver_id, public.participant_name(a.receiver_id),
         a.receiver_id, public.participant_name(a.receiver_id),
         case when p_locked then 'locked' else 'unlocked' end, true, p_reason, v_admin
    from public.assignments a
   where a.event_id = p_event and (p_giver is null or a.giver_id = p_giver) and a.locked <> p_locked;

  update public.assignments set locked = p_locked
   where event_id = p_event and (p_giver is null or giver_id = p_giver);
  if p_giver is null then
    update public.events set assignments_locked = p_locked where id = p_event;
  end if;

  perform public.write_audit(v_admin, case when p_locked then 'assignment.locked' else 'assignment.unlocked' end,
    case when p_giver is null then 'event' else 'assignment' end,
    coalesce(p_giver, p_event)::text, p_event,
    jsonb_build_object('scope', case when p_giver is null then 'all' else public.participant_name(p_giver) end), p_reason);
end;
$$;

-- ─── Administrator: accounts ────────────────────────────────────────────────
create or replace function public.admin_set_role(p_user uuid, p_role public.app_role, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin();
  v_old   public.app_role;
begin
  select role into v_old from public.user_roles where user_id = p_user for update;
  if not found then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;
  if p_user = v_admin and p_role <> 'admin' then
    raise exception 'You cannot remove your own administrator role.' using errcode = '42501';
  end if;
  if v_old = 'admin' and p_role <> 'admin'
     and (select count(*) from public.user_roles r join public.profiles p on p.id = r.user_id
           where r.role = 'admin' and p.status = 'active') <= 1 then
    raise exception 'At least one active administrator must remain.' using errcode = '55000';
  end if;
  update public.user_roles set role = p_role, granted_by = v_admin where user_id = p_user;
  perform public.write_audit(v_admin, 'account.role_changed', 'account', p_user::text, null,
    jsonb_build_object('from', v_old, 'to', p_role), p_reason);
end;
$$;

create or replace function public.admin_update_account(p_user uuid, p_full_name text, p_username text, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin();
  v_old   public.profiles%rowtype;
begin
  select * into v_old from public.profiles where id = p_user for update;
  if not found then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;
  update public.profiles
     set full_name = coalesce(nullif(btrim(p_full_name), ''), full_name),
         username = lower(nullif(btrim(p_username), ''))
   where id = p_user;
  perform public.write_audit(v_admin, 'account.updated', 'account', p_user::text, null,
    jsonb_build_object(
      'full_name', jsonb_build_object('from', v_old.full_name, 'to', coalesce(nullif(btrim(p_full_name), ''), v_old.full_name)),
      'username', jsonb_build_object('from', v_old.username, 'to', lower(nullif(btrim(p_username), '')))), p_reason);
end;
$$;

create or replace function public.admin_set_account_status(p_user uuid, p_status public.account_status, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.require_admin();
  v_old   public.account_status;
begin
  select status into v_old from public.profiles where id = p_user for update;
  if not found then
    raise exception 'Account not found.' using errcode = 'P0002';
  end if;
  if p_user = v_admin and p_status = 'deactivated' then
    raise exception 'You cannot deactivate your own account.' using errcode = '42501';
  end if;
  if p_status = 'deactivated' and public.has_role(p_user, 'admin')
     and (select count(*) from public.user_roles r join public.profiles p on p.id = r.user_id
           where r.role = 'admin' and p.status = 'active') <= 1 then
    raise exception 'At least one active administrator must remain.' using errcode = '55000';
  end if;
  update public.profiles set status = p_status where id = p_user;
  perform public.write_audit(v_admin,
    case when p_status = 'deactivated' then 'account.deactivated' else 'account.reactivated' end,
    'account', p_user::text, null, jsonb_build_object('from', v_old, 'to', p_status), p_reason);
end;
$$;

create or replace function public.admin_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.require_admin();
  return jsonb_build_object(
    'registered_users', (select count(*) from public.user_roles where role in ('participant', 'admin')),
    'guest_accounts', (select count(*) from public.user_roles where role = 'guest'),
    'administrators', (select count(*) from public.user_roles where role = 'admin'),
    'deactivated_accounts', (select count(*) from public.profiles where status = 'deactivated'),
    'events_total', (select count(*) from public.events),
    'events_active', (select count(*) from public.events where status in ('planning', 'drawn')),
    'events_archived', (select count(*) from public.events where status = 'archived'),
    'participants_total', (select count(*) from public.event_participants where status <> 'declined'),
    'assignments_total', (select count(*) from public.assignments),
    'assignments_revealed', (select count(*) from public.assignments a
                               join public.event_participants g on g.id = a.giver_id
                              where g.revealed_at is not null),
    'events_drawn', (select count(*) from public.events where drawn_at is not null),
    'pending_invitations', (select count(*) from public.invitations i
                              join public.event_participants p on p.id = i.participant_id
                             where i.status in ('pending', 'sent') and p.status = 'pending'),
    'staged_overrides', (select count(*) from public.assignments where draft_receiver_id is not null),
    'upcoming', coalesce((
      select jsonb_agg(u order by u.exchange_at) from (
        select e.id, e.name, e.exchange_at, e.status, e.currency, e.budget_max,
               (select count(*) from public.event_participants p where p.event_id = e.id and p.status <> 'declined') as participants
          from public.events e
         where e.exchange_at >= now() - interval '1 day' and e.status <> 'archived'
         order by e.exchange_at
         limit 6) u), '[]'::jsonb)
  );
end;
$$;

-- ─── Rate limiting & server bookkeeping (service role only) ─────────────────
create or replace function public.login_rate_status(p_identifier text, p_ip text, p_scope text default 'user')
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_window      interval := interval '15 minutes';
  v_max_id      integer := case when p_scope = 'admin' then 5 else 8 end;
  v_max_ip      integer := case when p_scope = 'admin' then 15 else 40 end;
  v_last_ok     timestamptz;
  v_fail_id     integer;
  v_fail_ip     integer;
  v_oldest      timestamptz;
begin
  select max(created_at) into v_last_ok from public.login_attempts
   where identifier = lower(p_identifier) and success;

  select count(*), min(created_at) into v_fail_id, v_oldest from public.login_attempts
   where identifier = lower(p_identifier) and not success
     and created_at > now() - v_window
     and created_at > coalesce(v_last_ok, '-infinity'::timestamptz);

  select count(*) into v_fail_ip from public.login_attempts
   where p_ip is not null and ip_address = p_ip and not success and created_at > now() - v_window;

  return jsonb_build_object(
    'allowed', v_fail_id < v_max_id and v_fail_ip < v_max_ip,
    'remaining', greatest(v_max_id - v_fail_id, 0),
    'retry_after_seconds', case when v_fail_id >= v_max_id or v_fail_ip >= v_max_ip
                                then greatest(ceil(extract(epoch from (coalesce(v_oldest, now()) + v_window - now())))::int, 60)
                                else 0 end
  );
end;
$$;

create or replace function public.record_login_attempt(p_identifier text, p_ip text, p_scope text, p_success boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.login_attempts (identifier, ip_address, scope, success)
  values (lower(p_identifier), p_ip, p_scope, p_success);
  delete from public.login_attempts where created_at < now() - interval '30 days';
$$;

create or replace function public.mark_invitations_sent(p_ids uuid[], p_ok boolean, p_error text default null)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.invitations
     set status = case when p_ok then (case when status = 'accepted' then status else 'sent'::public.invitation_status end)
                       else 'failed'::public.invitation_status end,
         send_count = send_count + case when p_ok then 1 else 0 end,
         last_sent_at = case when p_ok then now() else last_sent_at end,
         last_error = case when p_ok then null else left(p_error, 500) end
   where id = any (p_ids);
$$;

-- ─── Privileges for RPCs ────────────────────────────────────────────────────
-- Default-deny, then open exactly what each audience needs.
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.is_admin() to authenticated;
grant execute on function public.current_app_role() to authenticated;
grant execute on function public.is_active_user(uuid) to authenticated;
grant execute on function public.is_event_organizer(uuid) to authenticated;
grant execute on function public.is_event_member(uuid) to authenticated;
grant execute on function public.can_manage_event(uuid) to authenticated;
grant execute on function public.can_view_wishlist(uuid) to authenticated;

-- Anyone holding a link
grant execute on function public.get_invitation(text) to anon, authenticated;
grant execute on function public.get_event_preview(text) to anon, authenticated;
grant execute on function public.decline_invitation(text) to anon, authenticated;

-- Signed-in users (each function performs its own authorization)
grant execute on function public.create_event(jsonb) to authenticated;
grant execute on function public.set_event_status(uuid, public.event_status, text) to authenticated;
grant execute on function public.delete_event(uuid, text) to authenticated;
grant execute on function public.add_participant(uuid, text, text, uuid) to authenticated;
grant execute on function public.remove_participant(uuid, text) to authenticated;
grant execute on function public.set_exclusions(uuid, jsonb) to authenticated;
grant execute on function public.accept_invitation(text) to authenticated;
grant execute on function public.join_event(text, text) to authenticated;
grant execute on function public.respond_to_seat(uuid, boolean) to authenticated;
grant execute on function public.get_my_assignment(uuid) to authenticated;
grant execute on function public.reveal_my_assignment(uuid) to authenticated;
grant execute on function public.reset_assignments(uuid, text) to authenticated;

-- Administrators (each re-checks is_admin(), MFA-aware)
grant execute on function public.admin_save_assignments(uuid, jsonb, text, boolean, text) to authenticated;
grant execute on function public.admin_publish_overrides(uuid, text) to authenticated;
grant execute on function public.admin_discard_overrides(uuid, text) to authenticated;
grant execute on function public.admin_set_assignment_lock(uuid, uuid, boolean, text) to authenticated;
grant execute on function public.admin_set_role(uuid, public.app_role, text) to authenticated;
grant execute on function public.admin_update_account(uuid, text, text, text) to authenticated;
grant execute on function public.admin_set_account_status(uuid, public.account_status, text) to authenticated;
grant execute on function public.admin_stats() to authenticated;

-- Server only (service role). Never reachable from a browser session.
grant execute on all functions in schema public to service_role;
