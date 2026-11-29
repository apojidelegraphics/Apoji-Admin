-- Apoji Admin 3.4.2 (with Nexus '28 4.4.1). Run in the NEXUS Supabase project (SQL editor), after apoji-admin-3.3.1.sql.
-- Safe to run more than once.
--   1. Model settings: an agent's tier, free-key chat limit, who sees it and its BETA label (Agent prompts → Model settings)
--   2. A separate password for the Axiom page (the Owner sets it in My settings; not the team chat passphrase)
--   3. Terms history: every version of the Terms with what changed and how many people accepted it

-- =========================================================== 1. Model settings
create table if not exists public.agent_settings (
  agent text primary key check (agent ~ '^[a-z0-9][a-z0-9:_-]{1,39}$'),
  tier text check (tier is null or tier in ('base', 'standard', 'best', 'ultra')),
  free_limit int check (free_limit is null or free_limit >= -1),          -- null = the tier's own limit, -1 = unlimited
  stage text not null default 'all' check (stage in ('all', 'beta', 'admin', 'owner', 'off')),
  beta_label boolean,                                                       -- null = the agent's own label
  note text not null default '' check (length(note) <= 300),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.agent_settings enable row level security;
drop policy if exists agent_settings_read on public.agent_settings;
create policy agent_settings_read on public.agent_settings for select using (true);   -- the apps need it (like assistant_prompts)
grant select on public.agent_settings to anon, authenticated;

-- who may change them: the Owner, high-admin editors, or anyone given the "models" access
create or replace function public.agent_settings_can() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() and (public.is_owner(auth.uid()) or public.hi_can_write() or public.admin_has_perm('models', auth.uid()))
$$;

create or replace function public.admin_agent_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object('can', public.agent_settings_can(),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('agent', s.agent, 'tier', s.tier, 'free_limit', s.free_limit, 'stage', s.stage, 'beta_label', s.beta_label, 'note', s.note,
      'updated_at', s.updated_at, 'updated_by', (select username from public.profiles p where p.id = s.updated_by)) order by s.agent) from public.agent_settings s), '[]'::jsonb),
    'usage', coalesce((select jsonb_object_agg(assistant_name, n) from (select assistant_name, count(*) n from public.chat_usage group by assistant_name) x), '{}'::jsonb));
end $$;

create or replace function public.admin_agent_setting_set(p_agent text, p_tier text default null, p_free_limit int default null, p_stage text default 'all', p_beta_label boolean default null, p_note text default '')
returns jsonb language plpgsql security definer set search_path = public as $$
declare a text := lower(trim(coalesce(p_agent, '')));
begin
  if not public.agent_settings_can() then raise exception 'You need the Model settings access (ask the Owner)'; end if;
  if a = 'axiom' then raise exception 'Axiom is set on the Axiom page'; end if;
  if a !~ '^[a-z0-9][a-z0-9:_-]{1,39}$' then raise exception 'Bad agent id'; end if;
  insert into public.agent_settings (agent, tier, free_limit, stage, beta_label, note, updated_at, updated_by)
  values (a, nullif(p_tier, ''), p_free_limit, coalesce(nullif(p_stage, ''), 'all'), p_beta_label, left(coalesce(p_note, ''), 300), now(), auth.uid())
  on conflict (agent) do update set tier = excluded.tier, free_limit = excluded.free_limit, stage = excluded.stage, beta_label = excluded.beta_label, note = excluded.note, updated_at = now(), updated_by = auth.uid();
  insert into public.moderation_log (action, performed_by, details) values ('agent_settings', auth.uid(), jsonb_build_object('agent', a, 'tier', p_tier, 'free_limit', p_free_limit, 'stage', p_stage, 'beta_label', p_beta_label));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_agent_setting_reset(p_agent text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.agent_settings_can() then raise exception 'You need the Model settings access (ask the Owner)'; end if;
  delete from public.agent_settings where agent = lower(trim(p_agent));
  insert into public.moderation_log (action, performed_by, details) values ('agent_settings_reset', auth.uid(), jsonb_build_object('agent', lower(trim(p_agent))));
  return jsonb_build_object('ok', true);
end $$;

-- Test Run follows the same limits (try-chat → try_take). Defaults stay Lyte 95 / Neodela 28 / Flash unlimited.
create or replace function public.try_agent_limit(p_agent text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'tier', coalesce(s.tier, case p_agent when 'lyte' then 'standard' when 'neodela' then 'best' when 'flash' then 'base' else 'best' end),
    'limit', case when s.free_limit = -1 then null when s.free_limit is not null then s.free_limit
                  else case coalesce(s.tier, case p_agent when 'lyte' then 'standard' when 'neodela' then 'best' when 'flash' then 'base' else 'best' end)
                       when 'standard' then 95 when 'best' then 28 when 'base' then null else 0 end end,
    'stage', coalesce(s.stage, 'all'))
  from (select 1) one left join public.agent_settings s on s.agent = p_agent
$$;

create or replace function public.try_take(p_user uuid, p_kind text, p_agent text DEFAULT 'flash'::text)
 returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare d date := (now() at time zone 'utc')::date; u public.try_usage; lim int; used int; name text; m record; unlimited boolean; cfg jsonb;
begin
  select status, suspended_until into m from public.user_moderation where user_id = p_user;
  if found and (m.status = 'banned' or (m.status = 'suspended' and (m.suspended_until is null or m.suspended_until > now()))) then
    return jsonb_build_object('ok', false, 'error', 'account', 'message', 'Your account can''t use Nexus right now.');
  end if;
  -- 3.7: the Owner, High-Admins and Admins have no limits (still counted, for the dashboard)
  unlimited := exists (select 1 from public.admin_roles r where r.user_id = p_user and (r.level in ('high-admin', 'admin') or r.high_tier = 'owner'));
  insert into public.try_usage (user_id, day) values (p_user, d) on conflict do nothing;
  select * into u from public.try_usage where user_id = p_user and day = d for update;
  if p_kind = 'search' then
    if not unlimited and u.searches >= 60 then return jsonb_build_object('ok', false, 'error', 'daily', 'message', 'That''s 60 web searches today. More tomorrow!'); end if;
    update public.try_usage set searches = searches + 1 where user_id = p_user and day = d;
    return jsonb_build_object('ok', true);
  end if;
  if p_kind = 'extra' then
    if not unlimited and u.extra >= 120 then return jsonb_build_object('ok', false, 'error', 'daily', 'message', 'Thinking features are done for today. Plain answers still work.'); end if;
    update public.try_usage set extra = extra + 1 where user_id = p_user and day = d;
    return jsonb_build_object('ok', true);
  end if;
  -- 3.4.2: Model settings from Apoji Admin (tier, free-key limit, who can use it)
  cfg := public.try_agent_limit(p_agent);
  if cfg->>'stage' <> 'all' and not unlimited then
    return jsonb_build_object('ok', false, 'error', 'agent', 'message', format('%s isn''t available on the free key right now. Pick another agent.', initcap(p_agent)));
  end if;
  if cfg->>'tier' = 'ultra' then
    return jsonb_build_object('ok', false, 'error', 'agent', 'message', format('%s is on the Ultra tier and never runs on the free Nexus key. Add your own key in Settings.', initcap(p_agent)));
  end if;
  if not unlimited and u.main >= 200 then return jsonb_build_object('ok', false, 'error', 'daily', 'message', 'That''s 200 free answers today. Come back tomorrow, or add your own key in Settings.'); end if;
  name := case p_agent when 'lyte' then 'Nexus 28 Lyte' when 'neodela' then 'Nexus 28 Neodela' else 'Nexus 28 Flash' end;
  lim := (cfg->>'limit')::int;
  select count into used from public.chat_usage where user_id = p_user and assistant_name = name;
  used := coalesce(used, 0);
  if not unlimited and lim is not null and used >= lim then
    return jsonb_build_object('ok', false, 'error', 'agent', 'message', format('You''ve used your %s free %s chats. Flash is unlimited, or add your own key in Settings.', lim, initcap(p_agent)));
  end if;
  update public.try_usage set main = main + 1 where user_id = p_user and day = d;
  if unlimited then return jsonb_build_object('ok', true, 'today', u.main + 1, 'unlimited', true); end if;
  insert into public.chat_usage (user_id, assistant_name, count, updated_at) values (p_user, name, 1, now())
    on conflict (user_id, assistant_name) do update set count = public.chat_usage.count + 1, updated_at = now();
  return jsonb_build_object('ok', true, 'today', u.main + 1, 'left_today', 200 - u.main - 1, 'left_agent', case when lim is null then null else lim - used - 1 end);
end $function$;
revoke all on function public.try_take(uuid, text, text) from public, anon, authenticated;
grant execute on function public.try_take(uuid, text, text) to service_role;

create or replace function public.try_my_usage() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'today', coalesce((select main from public.try_usage where user_id = auth.uid() and day = (now() at time zone 'utc')::date), 0), 'daily', 200,
    'lyte', coalesce((select count from public.chat_usage where user_id = auth.uid() and assistant_name = 'Nexus 28 Lyte'), 0), 'lyte_limit', (public.try_agent_limit('lyte')->>'limit')::int,
    'neodela', coalesce((select count from public.chat_usage where user_id = auth.uid() and assistant_name = 'Nexus 28 Neodela'), 0), 'neodela_limit', (public.try_agent_limit('neodela')->>'limit')::int,
    'unlimited', exists (select 1 from public.admin_roles r where r.user_id = auth.uid() and (r.level in ('high-admin', 'admin') or r.high_tier = 'owner')))
$$;
revoke all on function public.try_my_usage() from public, anon;
grant execute on function public.try_my_usage() to authenticated;

-- the "models" access can be asked for and granted on the Admin access page like the others
alter table public.admin_permissions drop constraint if exists admin_permissions_perm_check;
alter table public.admin_permissions add constraint admin_permissions_perm_check check (perm = any (array['users_edit', 'users_create', 'changelog', 'axiom', 'testing', 'training', 'training_push', 'redeem', 'roles', 'maintenance', 'flags', 'models']));

-- =========================================================== 2. Axiom page password
-- The password is checked here (bcrypt via pgcrypto); the hash never leaves the database. The Owner sets or clears it.
create table if not exists public.admin_axiom_lock (
  id int primary key default 1 check (id = 1),
  hash text,
  set_by uuid references auth.users(id) on delete set null,
  set_at timestamptz
);
alter table public.admin_axiom_lock enable row level security;   -- no policies: only these functions read it
create table if not exists public.admin_axiom_lock_tries (user_id uuid not null, at timestamptz not null default now(), ok boolean not null default false);
create index if not exists admin_axiom_lock_tries_user on public.admin_axiom_lock_tries (user_id, at);
alter table public.admin_axiom_lock_tries enable row level security;

create or replace function public.admin_axiom_lock_state() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when not public.is_admin() then jsonb_build_object('set', false)
    else jsonb_build_object('set', coalesce((select hash is not null from public.admin_axiom_lock where id = 1), false),
      'set_at', (select set_at from public.admin_axiom_lock where id = 1), 'owner', public.is_owner(auth.uid())) end
$$;

create or replace function public.admin_axiom_lock_check(p_pass text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare h text; recent int;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select hash into h from public.admin_axiom_lock where id = 1;
  if h is null then return jsonb_build_object('ok', true, 'set', false); end if;
  delete from public.admin_axiom_lock_tries where at < now() - interval '1 day';
  select count(*) into recent from public.admin_axiom_lock_tries where user_id = auth.uid() and not ok and at > now() - interval '10 minutes';
  if recent >= 8 then return jsonb_build_object('ok', false, 'wait', true, 'message', 'Too many tries. Wait 10 minutes.'); end if;
  if extensions.crypt(coalesce(p_pass, ''), h) = h then
    insert into public.admin_axiom_lock_tries (user_id, ok) values (auth.uid(), true);
    return jsonb_build_object('ok', true, 'set', true);
  end if;
  insert into public.admin_axiom_lock_tries (user_id, ok) values (auth.uid(), false);
  insert into public.moderation_log (action, performed_by, details) values ('axiom_lock_wrong', auth.uid(), '{}'::jsonb);
  return jsonb_build_object('ok', false, 'message', 'That isn''t the Axiom page password.');
end $$;

create or replace function public.admin_axiom_lock_set(p_pass text) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_owner(auth.uid()) then raise exception 'Only the Owner can set the Axiom page password'; end if;
  if p_pass is not null and p_pass <> '' and length(p_pass) < 6 then raise exception 'Use at least 6 characters'; end if;
  insert into public.admin_axiom_lock (id, hash, set_by, set_at)
  values (1, case when coalesce(p_pass, '') = '' then null else extensions.crypt(p_pass, extensions.gen_salt('bf', 10)) end, auth.uid(), now())
  on conflict (id) do update set hash = excluded.hash, set_by = excluded.set_by, set_at = excluded.set_at;
  insert into public.moderation_log (action, performed_by, details) values (case when coalesce(p_pass, '') = '' then 'axiom_lock_cleared' else 'axiom_lock_set' end, auth.uid(), '{}'::jsonb);
  return jsonb_build_object('ok', true, 'set', coalesce(p_pass, '') <> '');
end $$;

-- =========================================================== 3. Terms history
create table if not exists public.terms_versions (
  version text primary key check (length(version) between 1 and 20),
  effective date,
  title text not null default '',
  changes jsonb not null default '[]'::jsonb,
  body jsonb,                       -- the sections as they were (so old versions can be read later)
  saved_at timestamptz not null default now(),
  saved_by uuid references auth.users(id) on delete set null
);
alter table public.terms_versions enable row level security;
drop policy if exists terms_versions_read on public.terms_versions;
create policy terms_versions_read on public.terms_versions for select using (true);   -- the terms are public anyway
grant select on public.terms_versions to anon, authenticated;

-- Apoji Admin records the version it ships with (and the "what changed" list) the first time an admin opens Terms.
-- An existing version keeps its text; only its "what changed" list and date can be filled in later.
create or replace function public.terms_version_record(p_version text, p_effective date, p_title text, p_changes jsonb, p_body jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  insert into public.terms_versions (version, effective, title, changes, body, saved_by)
  values (left(p_version, 20), p_effective, left(coalesce(p_title, ''), 200), case when jsonb_typeof(p_changes) = 'array' then p_changes else '[]'::jsonb end, p_body, auth.uid())
  on conflict (version) do update set
    changes = case when jsonb_array_length(public.terms_versions.changes) = 0 and jsonb_typeof(excluded.changes) = 'array' then excluded.changes else public.terms_versions.changes end,
    effective = coalesce(public.terms_versions.effective, excluded.effective),
    body = coalesce(public.terms_versions.body, excluded.body);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_terms_history() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return coalesce((select jsonb_agg(x order by x->>'sort' desc) from (
    select jsonb_build_object('version', v.version, 'effective', t.effective, 'title', t.title, 'changes', coalesce(t.changes, '[]'::jsonb), 'has_text', t.body is not null,
      'saved_at', t.saved_at, 'people', coalesce(a.n, 0), 'first', a.first, 'last', a.last, 'surfaces', coalesce(a.surfaces, '{}'::jsonb),
      'sort', lpad(split_part(v.version, '.', 1), 4, '0') || lpad(coalesce(nullif(split_part(v.version, '.', 2), ''), '0'), 4, '0') || lpad(coalesce(nullif(split_part(v.version, '.', 3), ''), '0'), 4, '0')) x
    from (select version from public.terms_versions union select distinct version from public.terms_acceptance) v
    left join public.terms_versions t on t.version = v.version
    left join (select version, count(*) n, min(accepted_at) first, max(accepted_at) last, jsonb_object_agg(coalesce(nullif(surface, ''), 'app'), c) surfaces
               from (select version, surface, accepted_at, count(*) over (partition by version, surface) c from public.terms_acceptance) q group by version) a on a.version = v.version) y), '[]'::jsonb);
end $$;

do $$ declare f text; begin
  foreach f in array array['agent_settings_can()', 'admin_agent_settings()', 'admin_agent_setting_set(text, text, integer, text, boolean, text)', 'admin_agent_setting_reset(text)',
    'admin_axiom_lock_state()', 'admin_axiom_lock_check(text)', 'admin_axiom_lock_set(text)', 'terms_version_record(text, date, text, jsonb, jsonb)', 'admin_terms_history()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke all on function public.try_agent_limit(text) from public, anon, authenticated;
grant execute on function public.try_agent_limit(text) to service_role;
