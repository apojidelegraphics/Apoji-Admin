-- Apoji Admin 3.7.1 (run in the NEXUS Supabase project, after nexus-v4.6.0.sql)
--   • Monra has no daily limit (it's for staff): its limit is cleared, so Apoji Admin shows "No limit".
-- Synthara's settings live in aARgon3 (aargon3-2.7.sql), not here.
update public.ai_prompts set daily_limit = null where name = 'monra';
