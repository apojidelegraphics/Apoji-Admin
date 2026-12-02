// Apoji Admin 3.7.0: Monra '28 (Supabase Edge Function "monra"), the operations AI inside Apoji Admin (the old Mexel
// Assistant). Admins only. It answers on the free Nexus key (free models only) and reads the live state:
//   · Nexus (this project, read here with the service role): accounts, chats, feedback, tasks, releases, incidents,
//     maintenance, flags, shifts, broadcasts, Nexus at Home, Apoji_News
//   · Mexel / aARgon3 (sent by the page, from the aARgon3 staff function with the admin's own sign-in): today, orders,
//     sales, promotions, shifts, team
// Personal details (emails, phones, passwords, tokens, keys) are left out before anything reaches the model.
// The prompt and the daily limit (200 a day per admin by default) are in Apoji Admin → Gladius & Monra.
//   POST { messages: [{ role, content }], mexel?: {...} } → text/event-stream
// Deploy: supabase functions deploy monra --no-verify-jwt
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const URL_ = Deno.env.get('SUPABASE_URL')!, SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Expose-Headers': 'X-Monra-Left' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const SECRET = /email|phone|password|passcode|token|secret|api_?key|^key$|ip_?hash|address|card|stripe_customer|push_sub|endpoint/i;
// keep only what's safe and useful: no personal details, short strings, at most `max` rows
function clean(v: unknown, depth = 0): unknown {
  if (v == null || typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.length > 300 ? v.slice(0, 300) + '…' : v;
  if (Array.isArray(v)) return v.slice(0, depth ? 25 : 60).map(x => clean(x, depth + 1));
  if (typeof v === 'object' && depth < 5) return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k]) => !SECRET.test(k)).map(([k, x]) => [k, clean(x, depth + 1)]));
  return undefined;
}
const DEFAULT = "Act as Monra '28, the operations AI for Apoji Delegraphics and Mexel. Read the live state below, give the key metrics first (OmniBrief), then concrete next steps (Proactix). Use Markdown.";

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST only' }, 405);
  try {
    const db = createClient(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: who } = await db.auth.getUser(jwt);
    if (!who?.user) return json({ ok: false, error: 'Sign in again.' }, 401);
    const { data: role } = await db.from('admin_roles').select('level').eq('user_id', who.user.id).maybeSingle();
    if (!role) return json({ ok: false, error: 'Monra is for the Apoji Team (admins) only.' }, 403);
    const b = await req.json().catch(() => ({}));
    const msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-10).filter((m: any) => m && ['user', 'assistant'].includes(m.role) && typeof m.content === 'string').map((m: any) => ({ role: m.role, content: m.content.slice(0, 8000) }));
    if (!msgs.length || msgs[msgs.length - 1].role !== 'user') return json({ ok: false, error: 'Ask Monra something.' });

    const { data: maint } = await db.from('maintenance_config').select('scope,enabled,message');
    const off = (maint || []).find((m: any) => (m.enabled === true || m.enabled === 'true') && ['monra'].includes(String(m.scope).trim().toLowerCase()));
    if (off) return json({ ok: false, error: off.message || 'Monra is down for maintenance.' });

    const { data: pr } = await db.from('ai_prompts').select('prompt,daily_limit').eq('name', 'monra').maybeSingle();
    const limit = Math.max(0, Math.min(10000, +(pr?.daily_limit ?? 200)));
    const { data: t } = await db.rpc('ai_take', { p_ai: 'monra', p_who: 'u:' + who.user.id, p_limit: limit });
    if (!t?.ok) return json({ ok: false, error: t?.message || `That's ${limit} questions today.` }, 429);

    // ---------- the live state of Nexus (each part on its own: a missing table just leaves it out)
    const now = Date.now(), day = new Date(now - 864e5).toISOString(), week = new Date(now - 7 * 864e5).toISOString(), soon = new Date(now + 7 * 864e5).toISOString();
    const count = async (table: string, f?: (q: any) => any) => { try { let q = db.from(table).select('*', { count: 'exact', head: true }); if (f) q = f(q); const { count: c, error } = await q; return error ? null : c; } catch { return null; } };
    const rows = async (table: string, cols: string, f?: (q: any) => any, n = 15) => { try { let q = db.from(table).select(cols).limit(n); if (f) q = f(q); const { data, error } = await q; return error ? null : data; } catch { return null; } };
    const S: Record<string, unknown> = {};
    const [acc, acc1, acc7, beta, chats1, chats7] = await Promise.all([count('profiles'), count('profiles', q => q.gte('created_at', day)), count('profiles', q => q.gte('created_at', week)), count('profiles', q => q.eq('is_beta_tester', true)),
      count('chat_usage', q => q.gte('created_at', day)), count('chat_usage', q => q.gte('created_at', week))]);
    S.nexus_accounts = { total: acc, new_24h: acc1, new_7d: acc7, beta_testers: beta, chats_24h: chats1, chats_7d: chats7 };
    const usage = await rows('chat_usage', 'assistant_name', q => q.gte('created_at', week), 5000);
    if (usage) { const by: Record<string, number> = {}; for (const u of usage as any[]) by[u.assistant_name || '?'] = (by[u.assistant_name || '?'] || 0) + 1; S.chats_by_agent_7d = by; }
    const [fbOpen, fbList, tasks, plans, incidents, flags, broadcasts, shifts, swaps, reports, home, news] = await Promise.all([
      count('feedback_reports', q => q.not('status', 'in', '(fixed,closed,wontfix,done)')),
      rows('feedback_reports', 'id,kind,title,status,priority,updated_at', q => q.order('updated_at', { ascending: false }), 12),
      rows('admin_tasks', 'title,status,due_date,priority', q => q.order('created_at', { ascending: false }), 20),
      rows('admin_release_plans', 'version,status,target_date,app', q => q.order('target_date', { ascending: true }), 10),
      rows('status_incidents', 'title,status,impact,created_at', q => q.order('created_at', { ascending: false }), 6),
      rows('feature_flags', 'key,stage', undefined, 60),
      rows('broadcasts', 'title,audience,send_at', q => q.order('send_at', { ascending: false }), 5),
      rows('admin_schedules', '*', q => q.gte('starts_at', new Date(now).toISOString()).lte('starts_at', soon).order('starts_at'), 30),
      count('staff_shift_swaps', q => q.eq('status', 'pending')),
      count('content_reports', q => q.eq('status', 'open')),
      (async () => { try { const { data } = await db.rpc('admin_home_overview'); return data; } catch { return null; } })(),
      count('articles', q => q.eq('status', 'published')),
    ]);
    Object.assign(S, { feedback_open: fbOpen, feedback_latest: fbList, admin_tasks: tasks, release_plans: plans, status_incidents: incidents, feature_flags: flags, recent_broadcasts: broadcasts,
      staff_schedule_next_7d: shifts, shift_swaps_pending: swaps, content_reports_open: reports, nexus_at_home: home, apoji_news_published_articles: news,
      maintenance_on: (maint || []).filter((m: any) => m.enabled === true || m.enabled === 'true').map((m: any) => m.scope) });
    // a username or an order number in the question: look it up
    const q = msgs[msgs.length - 1].content;
    const users = [...q.matchAll(/@([a-z0-9_.]{2,30})/gi)].map(m => m[1]).slice(0, 3);
    if (users.length) S.looked_up_users = await rows('profiles', 'username,nickname,created_at,is_beta_tester', qq => qq.in('username', users), 3);
    const mexel = clean(b.mexel || null);
    const state = JSON.stringify(clean({ nexus: S, mexel }));
    const system = `${pr?.prompt || DEFAULT}\n\nYou are inside Apoji Admin, talking with an Apoji Team member (${role.level}). It is ${new Date().toUTCString()}. Answer from the live state below; when it doesn't cover something, say exactly what's missing instead of guessing. Personal details are removed on purpose; never ask for them.\n\n[LIVE STATE]\n${state.slice(0, 60000)}`;

    const { data: keyRow } = await db.from('app_content').select('content').eq('key', 'openrouter_api_key').maybeSingle();
    const key = typeof keyRow?.content === 'string' ? keyRow.content.trim() : keyRow?.content?.key || '';
    if (!key) return json({ ok: false, error: 'The free Nexus key isn\'t set up (app_content → openrouter_api_key).' });
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', 'HTTP-Referer': 'https://apojidelegraphics.github.io/Apoji-Admin/', 'X-Title': "Monra '28 (Apoji Admin)" },
      body: JSON.stringify({ model: 'openrouter/free', stream: true, max_tokens: 2500, messages: [{ role: 'system', content: system }, ...msgs] }) });
    if (!res.ok || !res.body) { const j = await res.json().catch(() => ({})); return json({ ok: false, error: j?.error?.message || 'The model said ' + res.status }); }
    return new Response(res.body, { headers: { ...CORS, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'X-Monra-Left': String(t.left ?? '') } });
  } catch (e) {
    return json({ ok: false, error: String((e as Error)?.message || e).slice(0, 300) }, 200);
  }
});
