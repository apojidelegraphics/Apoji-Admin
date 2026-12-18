-- Apoji Admin 3.9.0 (with Nexus '28 4.9.3). Run in the Nexus Supabase project (yzbnxpkuhlxsuwzbjifx). Safe to run more than once.
-- 1) Feature flags for the 4.8.5–4.9 features, so Admin → Feature flags can switch them (everyone keeps them until you do).
insert into public.feature_flags (key, stage, title, description) values
  ('always_on', 'all', 'Always On', 'Says yes to every "Allow?" card, with a log and Undo.'),
  ('obsidian', 'all', 'Obsidian', 'Agents read and add to your Obsidian vault, and it can hold your knowledge base.'),
  ('hermes_agent', 'all', 'Hermes Agent', 'Agents can answer through your own Hermes Agent.'),
  ('kb_choice', 'all', 'Knowledge base: where it lives', 'Keep your knowledge base in Obsidian or your Home Supabase instead of Apoji Cloud.'),
  ('hindsight', 'all', 'Hindsight memory', 'Hindsight remembers across chats and brings back what matters.')
on conflict (key) do nothing;

-- 2) Release plans for what shipped since Admin 3.8.1, so Testing and "Publish release notes" have them.
insert into public.admin_release_plans (version, title, target_date, status, apps, items, notes) values
  ('4.9.0', 'The Observatory look, your knowledge base where you want it, Hindsight memory, and Apoji Group', '2026-12-18', 'released', array['nexus','n28c','test_run'],
   '[{"text":"Observatory look (default) and Classic HUD","kind":"feature","done":true},{"text":"Knowledge base in Apoji Cloud, Obsidian or Home Supabase","kind":"feature","done":true},{"text":"Hindsight memory","kind":"feature","done":true},{"text":"Apoji Group naming","kind":"chore","done":true}]'::jsonb, ''),
  ('4.9.1', 'A new N28C and Test Run, a gold Nexus Observatory, and stars on every theme', '2026-12-18', 'released', array['nexus','n28c','test_run'],
   '[{"text":"Nexus Observatory (gold) default theme","kind":"feature","done":true},{"text":"Stars on every theme","kind":"feature","done":true},{"text":"Solid menus","kind":"fix","done":true}]'::jsonb, ''),
  ('4.9.2', 'N28C and Test Run, really redesigned, and every Nexus web page under the stars', '2026-12-18', 'released', array['n28c','test_run'],
   '[{"text":"N28C redesign","kind":"feature","done":true},{"text":"Test Run redesign","kind":"feature","done":true},{"text":"Phones load the newest version","kind":"fix","done":true},{"text":"Every web page in the Observatory look","kind":"feature","done":true}]'::jsonb, ''),
  ('4.9.3', 'Switches for the newest features, ready for Apoji Admin 3.9.0', '2026-12-18', 'testing', array['nexus','admin'],
   '[{"text":"Feature flags: always_on, obsidian, hermes_agent, kb_choice, hindsight","kind":"feature","done":true},{"text":"Maintenance switch: knowledge","kind":"feature","done":true},{"text":"Apoji Admin 3.9.0: Observatory look, Knowledge page, Mission control","kind":"feature","done":true}]'::jsonb, '')
on conflict ((lower(version))) do nothing;

select key, stage from public.feature_flags where key in ('always_on', 'obsidian', 'hermes_agent', 'kb_choice', 'hindsight') order by key;
