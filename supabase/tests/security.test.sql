-- ════════════════════════════════════════════════════════════════════════════
-- Database security & integrity test-suite.
-- Simulates PostgREST exactly: each request runs as role `authenticated` (or
-- `anon` / `service_role`) with `request.jwt.claims` set, so Row Level Security,
-- column privileges and function grants are exercised for real.
-- Run with:  npm run test:db
-- ════════════════════════════════════════════════════════════════════════════
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
\o /dev/null

create schema tests;
grant usage on schema tests to anon, authenticated, service_role;

create function tests.ok(cond boolean, msg text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FAIL: %', msg; end if;
  raise notice 'ok - %', msg;
end $$;

create function tests.throws(stmt text, pattern text, msg text) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if sqlerrm ~* pattern then raise notice 'ok - % [%]', msg, sqlerrm; return; end if;
    raise exception 'FAIL: % — unexpected error: %', msg, sqlerrm;
  end;
  raise exception 'FAIL: % — expected an error matching /%/', msg, pattern;
end $$;

create function tests.claims(p_user uuid, p_aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, false);
$$;
grant execute on all functions in schema tests to anon, authenticated, service_role;

-- ─── Fixtures: accounts (as the auth service would create them) ─────────────
insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'admin@test.dev',   now(), '{"account_type":"admin","full_name":"Ada Admin"}', '{}'),
  ('a0000000-0000-4000-8000-000000000002', 'olivia@test.dev',  now(), '{}', '{"full_name":"Olivia Organizer"}'),
  ('a0000000-0000-4000-8000-000000000003', 'alice@test.dev',   now(), '{}', '{"full_name":"Alice"}'),
  ('a0000000-0000-4000-8000-000000000004', 'bob@test.dev',     now(), '{}', '{"full_name":"Bob"}'),
  ('a0000000-0000-4000-8000-000000000005', 'carol@test.dev',   now(), '{}', '{"full_name":"Carol"}'),
  ('a0000000-0000-4000-8000-000000000007', 'guest.one@guests.secret-santa.invalid', now(),
     '{"account_type":"guest","username":"guest.one","must_change_password":true,"full_name":"Gina Guest"}', '{}'),
  ('a0000000-0000-4000-8000-000000000008', 'mallory@test.dev', now(),
     '{}', '{"full_name":"Mallory","account_type":"admin","username":"hijack"}'),
  ('a0000000-0000-4000-8000-000000000009', 'admin2@test.dev',  now(), '{"account_type":"admin"}', '{}');
insert into auth.mfa_factors (user_id, status) values ('a0000000-0000-4000-8000-000000000009', 'verified');

-- ─── 1. Signup trigger ──────────────────────────────────────────────────────
select tests.ok((select role from public.user_roles where user_id = 'a0000000-0000-4000-8000-000000000001') = 'admin',
  'admin role comes from trusted app_metadata');
select tests.ok((select role from public.user_roles where user_id = 'a0000000-0000-4000-8000-000000000008') = 'participant',
  'user_metadata cannot grant the admin role');
select tests.ok((select username from public.profiles where id = 'a0000000-0000-4000-8000-000000000008') is null,
  'user_metadata cannot claim a username');
select tests.ok((select must_change_password and username = 'guest.one' from public.profiles where id = 'a0000000-0000-4000-8000-000000000007'),
  'guest gets username and must change temporary password');
select tests.ok((select count(*) = 8 from public.wishlists), 'every account gets an empty wishlist');

-- ─── 2. Privilege escalation is impossible ──────────────────────────────────
select tests.claims('a0000000-0000-4000-8000-000000000003');
set role authenticated;
select tests.throws($$update public.user_roles set role = 'admin' where user_id = auth.uid()$$, 'permission denied', 'user cannot update own role');
select tests.throws($$insert into public.user_roles (user_id, role) values (auth.uid(), 'admin')$$, 'permission denied', 'user cannot insert a role');
select tests.throws($$update public.profiles set status = 'active', must_change_password = false where id = auth.uid()$$, 'permission denied', 'user cannot change status / password flags');
select tests.throws($$select public.admin_set_role('a0000000-0000-4000-8000-000000000003', 'admin')$$, 'Administrator access required', 'admin RPC refuses non-admins');
select tests.throws($$select public.write_audit(auth.uid(), 'fake', 'x', null)$$, 'permission denied', 'clients cannot write audit entries');
select tests.throws($$insert into public.audit_logs (action, entity_type) values ('fake', 'x')$$, 'permission denied', 'clients cannot insert audit rows');
select tests.throws($$select public.apply_draw(gen_random_uuid(), '[]', auth.uid())$$, 'permission denied', 'apply_draw is server-only');
select tests.throws($$select * from public.login_attempts$$, 'permission denied', 'login attempts are server-only');
update public.profiles set full_name = 'Alice Liddell' where id = auth.uid();
select tests.ok((select full_name from public.profiles where id = auth.uid()) = 'Alice Liddell', 'user can edit own display name');
select tests.ok((select count(*) from public.profiles) = 1, 'user sees only their own profile');
select tests.ok((select count(*) from public.user_roles) = 1, 'user sees only their own role');
select tests.ok(not public.is_admin(), 'is_admin() is false for a participant');
reset role;

-- Guests cannot create exchanges
select tests.claims('a0000000-0000-4000-8000-000000000007');
set role authenticated;
select tests.throws($$select public.create_event('{"name":"Nope","organizer_name":"G","exchange_at":"2099-12-24T18:00:00Z","budget_max":20}')$$,
  'Guest accounts cannot create', 'guest cannot create an exchange');
select tests.throws($$update public.profiles set must_change_password = false where id = auth.uid()$$, 'permission denied', 'guest cannot skip the temporary-password change');
reset role;

-- ─── 3. Organizer creates an exchange atomically ────────────────────────────
select tests.claims('a0000000-0000-4000-8000-000000000002');
set role authenticated;
select public.create_event($${
  "name": "Office Party", "organizer_name": "Olivia", "exchange_at": "2099-12-20T18:00:00Z",
  "budget_min": 20, "budget_max": 50, "currency": "eur", "organizer_participates": true,
  "participants": [
    {"key": "a", "name": "Alice", "email": "Alice@Test.dev"},
    {"key": "b", "name": "Bob", "email": "bob@test.dev"},
    {"key": "c", "name": "Carol"},
    {"key": "d", "name": "Dave", "email": "dave@test.dev"}
  ],
  "exclusions": [["a", "b"]]
}$$::jsonb) as ev \gset
select tests.ok((select count(*) = 5 from public.event_participants where event_id = :'ev'), 'organizer + 4 seats created');
select tests.ok((select currency = 'EUR' from public.events where id = :'ev'), 'currency normalised');
select tests.ok((select count(*) = 4 from public.invitations where event_id = :'ev'), 'organizer can read invitations');
select tests.ok((select count(*) = 1 from public.event_exclusions where event_id = :'ev'), 'exclusion stored');
select tests.throws(format($$select public.create_event('{"name":"Bad","organizer_name":"O","exchange_at":"2099-01-01T00:00:00Z","budget_min":50,"budget_max":10}')$$),
  'events_budget_range', 'budget range enforced');
select tests.throws($$select public.create_event('{"name":"Dup","organizer_name":"O","exchange_at":"2099-01-01T00:00:00Z","budget_max":10,"participants":[{"name":"A","email":"x@y.dev"},{"name":"B","email":"X@y.dev"}]}')$$,
  'invitations_event_email_key', 'duplicate emails rejected (whole event rolled back)');
select tests.ok((select count(*) = 1 from public.events), 'failed creations left nothing behind');
reset role;

select p.id as p_olivia from public.event_participants p where p.event_id = :'ev' and p.is_organizer \gset
select p.id as p_alice, i.token as t_alice from public.event_participants p join public.invitations i on i.participant_id = p.id where p.display_name = 'Alice' \gset
select p.id as p_bob, i.token as t_bob from public.event_participants p join public.invitations i on i.participant_id = p.id where p.display_name = 'Bob' \gset
select p.id as p_carol, i.token as t_carol from public.event_participants p join public.invitations i on i.participant_id = p.id where p.display_name = 'Carol' \gset
select p.id as p_dave from public.event_participants p where p.display_name = 'Dave' \gset
select invite_code as code from public.events where id = :'ev' \gset

-- ─── 4. Invitations & joining ───────────────────────────────────────────────
set role anon;
select tests.ok((public.get_invitation(:'t_alice') -> 'event' ->> 'name') = 'Office Party', 'anyone holding the link sees the invitation preview');
select tests.ok(public.get_invitation('not-a-real-token') is null, 'garbage tokens reveal nothing');
select tests.throws($$select * from public.events$$, 'permission denied', 'anon cannot read tables');
reset role;

select tests.claims('a0000000-0000-4000-8000-000000000003');
set role authenticated;
select tests.ok(public.accept_invitation(:'t_alice') = :'ev', 'Alice accepts her invitation');
select tests.ok((select count(*) = 0 from public.invitations), 'participants cannot see invitation emails');
select tests.ok((select count(*) = 5 from public.event_participants where event_id = :'ev'), 'members see the participant list');
reset role;

select tests.claims('a0000000-0000-4000-8000-000000000008');
set role authenticated;
select tests.throws(format($$select public.accept_invitation(%L)$$, :'t_alice'), 'already claimed', 'Mallory cannot steal a claimed seat');
select tests.ok((select count(*) = 0 from public.events), 'outsider sees no exchanges');
select tests.ok((select count(*) = 0 from public.event_participants), 'outsider sees no participants');
select tests.throws(format($$select public.add_participant(%L, 'Sneaky')$$, :'ev'), 'Only the organizer', 'outsider cannot add people');
update public.events set budget_max = 1 where id = :'ev';
reset role;
select tests.ok((select budget_max = 50 from public.events where id = :'ev'), 'outsider update changed nothing');

select tests.claims('a0000000-0000-4000-8000-000000000004');
set role authenticated;
select tests.ok(public.accept_invitation(:'t_bob') = :'ev', 'Bob accepts');
reset role;
select tests.claims('a0000000-0000-4000-8000-000000000005');
set role authenticated;
select tests.ok(public.accept_invitation(:'t_carol') = :'ev', 'Carol accepts');
reset role;

-- Dave signs up later with the invited (verified) address → seat auto-linked.
insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values ('a0000000-0000-4000-8000-000000000006', 'dave@test.dev', now(), '{"full_name":"Dave"}');
select tests.ok((select user_id = 'a0000000-0000-4000-8000-000000000006' and status = 'pending' from public.event_participants where id = :'p_dave'),
  'verified email auto-links the reserved seat');
-- An unverified sign-up with someone else's invited email links nothing.
select tests.claims('a0000000-0000-4000-8000-000000000006');
set role authenticated;
select public.respond_to_seat(:'ev', true);
select tests.ok((select status = 'joined' from public.event_participants where id = :'p_dave'), 'Dave confirms his seat');
select tests.ok((public.get_my_assignment(:'ev') ->> 'state') = 'not_drawn', 'no assignment before the draw');
reset role;

-- ─── 5. Drawing names (server-side, service role) ───────────────────────────
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
set role service_role;
select tests.throws(format($$select public.apply_draw(%L, %L, 'a0000000-0000-4000-8000-000000000004')$$, :'ev',
  json_build_array(json_build_object('giver', :'p_olivia', 'receiver', :'p_alice'))),
  'Only the organizer', 'a participant cannot trigger the draw');
select tests.throws(format($$select public.apply_draw(%L, %L, 'a0000000-0000-4000-8000-000000000002')$$, :'ev', json_build_array(
    json_build_object('giver', :'p_olivia', 'receiver', :'p_olivia'), json_build_object('giver', :'p_alice', 'receiver', :'p_carol'),
    json_build_object('giver', :'p_carol', 'receiver', :'p_bob'), json_build_object('giver', :'p_bob', 'receiver', :'p_dave'),
    json_build_object('giver', :'p_dave', 'receiver', :'p_alice'))),
  'own Secret Santa', 'self-assignment rejected');
select tests.throws(format($$select public.apply_draw(%L, %L, 'a0000000-0000-4000-8000-000000000002')$$, :'ev', json_build_array(
    json_build_object('giver', :'p_olivia', 'receiver', :'p_carol'), json_build_object('giver', :'p_alice', 'receiver', :'p_bob'),
    json_build_object('giver', :'p_bob', 'receiver', :'p_dave'), json_build_object('giver', :'p_carol', 'receiver', :'p_olivia'),
    json_build_object('giver', :'p_dave', 'receiver', :'p_alice'))),
  'Excluded pairs', 'exclusion rule enforced');
select tests.throws(format($$select public.apply_draw(%L, %L, 'a0000000-0000-4000-8000-000000000002')$$, :'ev', json_build_array(
    json_build_object('giver', :'p_olivia', 'receiver', :'p_alice'), json_build_object('giver', :'p_alice', 'receiver', :'p_carol'),
    json_build_object('giver', :'p_carol', 'receiver', :'p_bob'), json_build_object('giver', :'p_bob', 'receiver', :'p_carol'))),
  'Has no recipient: Dave', 'incomplete / duplicate mapping rejected');
select public.apply_draw(:'ev', json_build_array(
    json_build_object('giver', :'p_olivia', 'receiver', :'p_alice'), json_build_object('giver', :'p_alice', 'receiver', :'p_carol'),
    json_build_object('giver', :'p_carol', 'receiver', :'p_bob'), json_build_object('giver', :'p_bob', 'receiver', :'p_dave'),
    json_build_object('giver', :'p_dave', 'receiver', :'p_olivia'))::jsonb, 'a0000000-0000-4000-8000-000000000002');
reset role;
select tests.ok((select status = 'drawn' from public.events where id = :'ev'), 'event marked drawn');
select tests.ok((select count(*) = 5 from public.assignments where event_id = :'ev'), 'five assignments written');

-- ─── 6. Privacy of assignments ──────────────────────────────────────────────
select tests.claims('a0000000-0000-4000-8000-000000000002');
set role authenticated;
select tests.ok((select count(*) = 0 from public.assignments), 'organizer cannot see the mapping');
select tests.ok((select count(*) = 0 from public.assignment_history), 'organizer cannot see assignment history');
select tests.throws(format($$select public.set_exclusions(%L, '[]')$$, :'ev'), 'Reset the draw', 'organizer cannot change exclusions after the draw');
select tests.throws(format($$select public.add_participant(%L, 'Late Larry')$$, :'ev'), 'already been drawn', 'cannot add people after the draw');
reset role;

select tests.claims('a0000000-0000-4000-8000-000000000003');
set role authenticated;
select tests.ok((select count(*) = 0 from public.assignments), 'participant cannot read assignments table');
select tests.ok((public.get_my_assignment(:'ev') ->> 'state') = 'ready', 'Alice sees a wrapped gift (not yet revealed)');
select tests.ok(public.get_my_assignment(:'ev') -> 'recipient' is null, 'no recipient data before reveal');
select tests.ok((public.reveal_my_assignment(:'ev') -> 'recipient' ->> 'display_name') = 'Carol', 'Alice reveals Carol');
reset role;

select tests.claims('a0000000-0000-4000-8000-000000000004');
set role authenticated;
select tests.ok((public.get_my_assignment(:'ev') ->> 'state') = 'ready', 'Bob only knows his own gift is waiting');
reset role;

-- ─── 7. Wishlists: owner, revealed Santa and admins only ────────────────────
select tests.claims('a0000000-0000-4000-8000-000000000005');
set role authenticated;
insert into public.wishlist_items (wishlist_id, user_id, title, url, priority)
select id, auth.uid(), 'Fountain pen', 'https://example.com/pen', 1 from public.wishlists where user_id = auth.uid();
update public.wishlists set interests = array['ink', 'stationery'], sizes = '{"top":"M"}' where user_id = auth.uid();
select tests.ok((select count(*) = 1 from public.wishlists), 'cannot see someone else''s wishlist');
reset role;

select tests.claims('a0000000-0000-4000-8000-000000000004');
set role authenticated;
select w.id as bob_wishlist from public.wishlists w where w.user_id = auth.uid() \gset
reset role;
select tests.claims('a0000000-0000-4000-8000-000000000005');
set role authenticated;
select tests.throws(format($$insert into public.wishlist_items (wishlist_id, user_id, title) values (%L, auth.uid(), 'spoof')$$, :'bob_wishlist'),
  'row-level security', 'user_id spoofing into another wishlist is blocked');
reset role;
select tests.claims('a0000000-0000-4000-8000-000000000005');
set role authenticated;
select tests.throws($$update public.wishlist_items set image_path = 'a0000000-0000-4000-8000-000000000004/stolen.png' where title = 'Fountain pen'$$,
  'own wishlist folder', 'wishlist images must live in the owner''s own storage folder');
update public.wishlist_items set image_path = 'a0000000-0000-4000-8000-000000000005/pen.png' where title = 'Fountain pen';
select tests.ok((select count(*) = 1 from public.wishlist_items where image_path like 'a0000000-0000-4000-8000-000000000005/%'), 'own-folder image path accepted');
reset role;

select tests.claims('a0000000-0000-4000-8000-000000000003');
set role authenticated;
select tests.ok((select count(*) = 1 from public.wishlist_items where title = 'Fountain pen'), 'Alice (Carol''s Santa) can read Carol''s wishlist');
select tests.ok((public.get_my_assignment(:'ev') -> 'recipient' -> 'wishlist' -> 'items' -> 0 ->> 'title') = 'Fountain pen', 'reveal payload includes wishlist');
reset role;
select tests.claims('a0000000-0000-4000-8000-000000000004');
set role authenticated;
select tests.ok((select count(*) = 0 from public.wishlist_items where title = 'Fountain pen'), 'Bob cannot read Carol''s wishlist');
reset role;
select tests.claims('a0000000-0000-4000-8000-000000000002');
set role authenticated;
select tests.ok((select count(*) = 0 from public.wishlist_items where user_id = 'a0000000-0000-4000-8000-000000000003'),
  'Olivia (unrevealed Santa) cannot read Alice''s wishlist yet');
reset role;

-- Storage folder isolation
select tests.claims('a0000000-0000-4000-8000-000000000005');
set role authenticated;
insert into storage.objects (bucket_id, name) values ('wishlist-images', 'a0000000-0000-4000-8000-000000000005/pen.png');
select tests.throws($$insert into storage.objects (bucket_id, name) values ('wishlist-images', 'a0000000-0000-4000-8000-000000000004/evil.png')$$,
  'row-level security', 'cannot upload into another user''s folder');
reset role;
select tests.claims('a0000000-0000-4000-8000-000000000003');
set role authenticated;
select tests.ok((select count(*) = 1 from storage.objects where name like 'a0000000-0000-4000-8000-000000000005/%'), 'Santa can view recipient images');
reset role;
select tests.claims('a0000000-0000-4000-8000-000000000004');
set role authenticated;
select tests.ok((select count(*) = 0 from storage.objects), 'others cannot view the images');
reset role;

-- ─── 8. Organizer limits after a reveal ─────────────────────────────────────
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
set role service_role;
select tests.throws(format($$select public.apply_draw(%L, public.effective_mapping(%L), 'a0000000-0000-4000-8000-000000000002', 'regenerate')$$, :'ev', :'ev'),
  'already revealed', 'organizer cannot redraw after someone revealed');
reset role;
select tests.claims('a0000000-0000-4000-8000-000000000002');
set role authenticated;
select tests.throws(format($$select public.remove_participant(%L)$$, :'p_dave'), 'already been revealed', 'organizer cannot remove people after a reveal');
select tests.throws(format($$select public.reset_assignments(%L)$$, :'ev'), 'already revealed', 'organizer cannot reset after a reveal');
reset role;

-- ─── 9. Admin control: MFA-aware admin check ────────────────────────────────
select tests.claims('a0000000-0000-4000-8000-000000000009', 'aal1');
set role authenticated;
select tests.ok(not public.is_admin(), 'admin with MFA enrolled is NOT admin at aal1');
select tests.throws($$select public.admin_stats()$$, 'Administrator access required', 'MFA admin blocked until aal2');
select tests.ok((select count(*) = 0 from public.assignments), 'MFA admin cannot read assignments at aal1');
reset role;
select tests.claims('a0000000-0000-4000-8000-000000000009', 'aal2');
set role authenticated;
select tests.ok(public.is_admin(), 'MFA admin is admin at aal2');
reset role;

-- ─── 10. Admin assignment management + Master Override ──────────────────────
select tests.claims('a0000000-0000-4000-8000-000000000001');
set role authenticated;
select tests.ok((select count(*) = 5 from public.assignments where event_id = :'ev'), 'admin sees the full mapping');
select tests.ok((public.admin_stats() ->> 'assignments_total')::int = 5, 'admin stats work');

-- invalid edit (Alice → Bob violates exclusion) is rejected and nothing changes
select tests.throws(format($$select public.admin_save_assignments(%L, %L, 'Testing exclusion')$$, :'ev', json_build_array(
    json_build_object('giver', :'p_olivia', 'receiver', :'p_alice'), json_build_object('giver', :'p_alice', 'receiver', :'p_bob'),
    json_build_object('giver', :'p_bob', 'receiver', :'p_dave'), json_build_object('giver', :'p_carol', 'receiver', :'p_carol'),
    json_build_object('giver', :'p_dave', 'receiver', :'p_olivia'))),
  'Excluded pairs', 'admin edit that breaks rules is rejected');
select tests.throws(format($$select public.admin_save_assignments(%L, '[]', '')$$, :'ev'),
  'reason', 'a reason is required for manual changes');

-- stage a private override: Alice ↔ Bob swap recipients (Alice → Dave, Bob → Carol)
select public.admin_save_assignments(:'ev', json_build_array(
    json_build_object('giver', :'p_olivia', 'receiver', :'p_alice'), json_build_object('giver', :'p_alice', 'receiver', :'p_dave'),
    json_build_object('giver', :'p_carol', 'receiver', :'p_bob'), json_build_object('giver', :'p_bob', 'receiver', :'p_carol'),
    json_build_object('giver', :'p_dave', 'receiver', :'p_olivia'))::jsonb, 'Alice asked to swap', false);
select tests.ok((select draft_receiver_id = :'p_dave'::uuid from public.assignments where giver_id = :'p_alice'), 'override staged privately');
reset role;

select tests.claims('a0000000-0000-4000-8000-000000000003');
set role authenticated;
select tests.ok((public.get_my_assignment(:'ev') -> 'recipient' ->> 'display_name') = 'Carol', 'Alice still sees Carol while override is staged');
reset role;

select tests.claims('a0000000-0000-4000-8000-000000000001');
set role authenticated;
select public.admin_publish_overrides(:'ev', 'Publishing swap');
select tests.ok((select receiver_id = :'p_dave'::uuid and draft_receiver_id is null from public.assignments where giver_id = :'p_alice'), 'override published');
reset role;

select tests.claims('a0000000-0000-4000-8000-000000000003');
set role authenticated;
select tests.ok((public.get_my_assignment(:'ev') ->> 'state') = 'ready', 'Alice gets a fresh reveal after publish');
select tests.ok((public.reveal_my_assignment(:'ev') -> 'recipient' ->> 'display_name') = 'Dave', 'Alice now reveals Dave');
select tests.ok((select count(*) = 0 from public.wishlist_items where title = 'Fountain pen'), 'Alice lost access to Carol''s wishlist');
reset role;

-- Locks
select tests.claims('a0000000-0000-4000-8000-000000000001');
set role authenticated;
select public.admin_set_assignment_lock(:'ev', :'p_olivia', true, 'Gift already bought');
select tests.throws(format($$select public.admin_save_assignments(%L, %L, 'Try moving a locked row', true)$$, :'ev', json_build_array(
    json_build_object('giver', :'p_olivia', 'receiver', :'p_bob'), json_build_object('giver', :'p_alice', 'receiver', :'p_dave'),
    json_build_object('giver', :'p_carol', 'receiver', :'p_alice'), json_build_object('giver', :'p_bob', 'receiver', :'p_carol'),
    json_build_object('giver', :'p_dave', 'receiver', :'p_olivia'))),
  'Locked assignments cannot change', 'locked assignment protected');
select public.admin_set_assignment_lock(:'ev', null, false, 'Unlock all');
select tests.ok((select bool_and(not locked) from public.assignments where event_id = :'ev'), 'unlock works');

-- Swap that requires the deferred unique constraint (two receivers trade places)
select public.admin_save_assignments(:'ev', json_build_array(
    json_build_object('giver', :'p_olivia', 'receiver', :'p_bob'), json_build_object('giver', :'p_alice', 'receiver', :'p_dave'),
    json_build_object('giver', :'p_carol', 'receiver', :'p_alice'), json_build_object('giver', :'p_bob', 'receiver', :'p_carol'),
    json_build_object('giver', :'p_dave', 'receiver', :'p_olivia'))::jsonb, 'Publish directly', true);
select tests.ok((select receiver_id = :'p_bob'::uuid from public.assignments where giver_id = :'p_olivia'), 'direct publish with swap succeeded');

-- Accounts
select tests.throws($$select public.admin_set_role('a0000000-0000-4000-8000-000000000001', 'participant')$$, 'own administrator role', 'admin cannot demote themself');
select tests.throws($$select public.admin_set_account_status('a0000000-0000-4000-8000-000000000001', 'deactivated')$$, 'own account', 'admin cannot deactivate themself');
select public.admin_set_account_status('a0000000-0000-4000-8000-000000000008', 'deactivated', 'Suspicious activity');
reset role;
select tests.claims('a0000000-0000-4000-8000-000000000008');
set role authenticated;
select tests.throws($$select public.join_event('x')$$, 'deactivated', 'deactivated accounts are blocked in every RPC');
reset role;

-- Admin removes a participant after the reveal → the draw resets safely
select tests.claims('a0000000-0000-4000-8000-000000000001');
set role authenticated;
select public.remove_participant(:'p_dave', 'Dave moved away');
select tests.ok((select status = 'planning' from public.events where id = :'ev'), 'removing someone resets the draw');
select tests.ok((select count(*) = 0 from public.assignments where event_id = :'ev'), 'old assignments cleared');
select tests.ok((select count(*) > 0 from public.assignment_history where event_id = :'ev' and change_type = 'reset'), 'reset recorded in history');
reset role;

-- ─── 11. Audit trail ────────────────────────────────────────────────────────
select tests.ok((select count(*) from public.audit_logs where action = 'event.created') = 1, 'event creation audited');
select tests.ok((select count(*) from public.audit_logs where action = 'assignment.generated') = 1, 'draw audited');
select tests.ok((select count(*) from public.audit_logs where action = 'assignment.changed' and reason = 'Alice asked to swap'
                   and actor_id = 'a0000000-0000-4000-8000-000000000001'
                   and details -> 'changes' @> '[{"giver":"Alice","previous":"Carol","new":"Dave"}]') = 1,
  'manual change audited with admin, previous, new and reason');
select tests.ok((select count(*) from public.audit_logs where action = 'account.deactivated') = 1, 'deactivation audited');
select tests.ok((select count(*) from public.audit_logs where action = 'participant.removed') = 1, 'removal audited');
select tests.throws($$update public.audit_logs set reason = 'tampered'$$, 'append-only', 'audit log cannot be edited');
select tests.throws($$delete from public.audit_logs$$, 'append-only', 'audit log cannot be deleted');
select tests.claims('a0000000-0000-4000-8000-000000000003');
set role authenticated;
select tests.ok((select count(*) = 0 from public.audit_logs), 'participants cannot read the audit log');
reset role;

-- ─── 12. Login rate limiting ────────────────────────────────────────────────
select public.record_login_attempt('victim@test.dev', '10.0.0.1', 'admin', false) from generate_series(1, 5);
select tests.ok(not (public.login_rate_status('victim@test.dev', '10.0.0.9', 'admin') ->> 'allowed')::boolean, 'admin login locked after 5 failures');
select tests.ok((public.login_rate_status('someone@test.dev', '10.0.0.9', 'user') ->> 'allowed')::boolean, 'other identities unaffected');
select set_config('request.jwt.claims', '{"role":"anon"}', false);
set role anon;
select tests.throws($$select public.login_rate_status('x', 'y')$$, 'permission denied', 'rate-limit internals are server-only');
reset role;

\o
\echo '✔ all database security tests passed'
