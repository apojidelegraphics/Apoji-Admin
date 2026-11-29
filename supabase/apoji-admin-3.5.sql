-- Apoji Admin 3.5.0 (with Nexus '28 4.4.2). Run in the NEXUS Supabase project (SQL editor), after apoji-admin-3.4.2.sql.
-- Safe to run more than once.
--   Agent Settings: every agent (Flash, Lyte, Neodela, Solis, Paragon, the classic models, and Axiom's look) gets a color,
--   a gradient and a tagline next to its tier, free chats, who sees it and BETA label.

alter table public.agent_settings add column if not exists color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$');
alter table public.agent_settings add column if not exists gradient text[] check (gradient is null or (array_length(gradient, 1) = 2 and gradient[1] ~ '^#[0-9a-fA-F]{6}$' and gradient[2] ~ '^#[0-9a-fA-F]{6}$'));
alter table public.agent_settings add column if not exists tagline text check (tagline is null or length(tagline) <= 120);
alter table public.agent_settings add column if not exists prompt_name text check (prompt_name is null or length(prompt_name) <= 120);   -- classic models are matched by their prompt's name

-- who may change them: the Owner, high-admin editors, or anyone given the "models" access (as before); Axiom's look also
-- by the people who manage Axiom
create or replace function public.admin_agent_settings() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object('can', public.agent_settings_can(), 'axiom', public.agent_settings_can() or public.apex_can_manage(),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('agent', s.agent, 'tier', s.tier, 'free_limit', s.free_limit, 'stage', s.stage, 'beta_label', s.beta_label, 'note', s.note,
      'color', s.color, 'gradient', to_jsonb(s.gradient), 'tagline', s.tagline, 'prompt_name', s.prompt_name,
      'updated_at', s.updated_at, 'updated_by', (select username from public.profiles p where p.id = s.updated_by)) order by s.agent) from public.agent_settings s), '[]'::jsonb),
    'usage', coalesce((select jsonb_object_agg(assistant_name, n) from (select assistant_name, count(*) n from public.chat_usage group by assistant_name) x), '{}'::jsonb));
end $$;

drop function if exists public.admin_agent_setting_set(text, text, integer, text, boolean, text);
create or replace function public.admin_agent_setting_set(p_agent text, p_tier text default null, p_free_limit int default null, p_stage text default 'all', p_beta_label boolean default null,
  p_note text default '', p_color text default null, p_gradient text[] default null, p_tagline text default null, p_prompt_name text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a text := lower(trim(coalesce(p_agent, ''))); ax boolean := a = 'axiom';
begin
  if ax then
    if not (public.agent_settings_can() or public.apex_can_manage()) then raise exception 'You need to manage Axiom (or have the Model settings access) for this'; end if;
  elsif not public.agent_settings_can() then raise exception 'You need the Model settings access (ask the Owner)'; end if;
  if a !~ '^[a-z0-9][a-z0-9:_-]{1,39}$' then raise exception 'Bad agent id'; end if;
  if p_color is not null and p_color !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Colors are hex, like #F59E0B'; end if;
  if p_gradient is not null and (array_length(p_gradient, 1) <> 2 or p_gradient[1] !~ '^#[0-9a-fA-F]{6}$' or p_gradient[2] !~ '^#[0-9a-fA-F]{6}$') then raise exception 'A gradient is two hex colors'; end if;
  insert into public.agent_settings (agent, tier, free_limit, stage, beta_label, note, color, gradient, tagline, prompt_name, updated_at, updated_by)
  values (a, case when ax then null else nullif(p_tier, '') end, case when ax then null else p_free_limit end, case when ax then 'all' else coalesce(nullif(p_stage, ''), 'all') end,
          p_beta_label, left(coalesce(p_note, ''), 300), p_color, p_gradient, nullif(left(coalesce(p_tagline, ''), 120), ''), nullif(left(coalesce(p_prompt_name, ''), 120), ''), now(), auth.uid())
  on conflict (agent) do update set tier = excluded.tier, free_limit = excluded.free_limit, stage = excluded.stage, beta_label = excluded.beta_label, note = excluded.note,
    color = excluded.color, gradient = excluded.gradient, tagline = excluded.tagline, prompt_name = excluded.prompt_name, updated_at = now(), updated_by = auth.uid();
  insert into public.moderation_log (action, performed_by, details) values ('agent_settings', auth.uid(), jsonb_build_object('agent', a, 'tier', p_tier, 'free_limit', p_free_limit, 'stage', p_stage,
    'beta_label', p_beta_label, 'color', p_color, 'gradient', to_jsonb(p_gradient), 'tagline', p_tagline));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.admin_agent_setting_reset(p_agent text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a text := lower(trim(p_agent));
begin
  if a = 'axiom' then
    if not (public.agent_settings_can() or public.apex_can_manage()) then raise exception 'You need to manage Axiom (or have the Model settings access) for this'; end if;
  elsif not public.agent_settings_can() then raise exception 'You need the Model settings access (ask the Owner)'; end if;
  delete from public.agent_settings where agent = a;
  insert into public.moderation_log (action, performed_by, details) values ('agent_settings_reset', auth.uid(), jsonb_build_object('agent', a));
  return jsonb_build_object('ok', true);
end $$;

do $$ declare f text; begin
  foreach f in array array['admin_agent_settings()', 'admin_agent_setting_set(text, text, integer, text, boolean, text, text, text[], text, text)', 'admin_agent_setting_reset(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- the apps read the new columns (public read, like before)
grant select on public.agent_settings to anon, authenticated;
