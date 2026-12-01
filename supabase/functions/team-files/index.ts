// Apoji Admin 3.5.1: Team Files (Supabase Edge Function "team-files"). Lets admins browse, search and download the
// team's Dropbox folder from Apoji Admin. The Dropbox keys never leave this function: the page only gets file names
// and short-lived (4-hour) download links.
//   POST { action: 'list', path? }   → { ok, path, entries: [{ name, path, kind: 'folder'|'file', size, modified }] }
//   POST { action: 'search', q }     → { ok, entries }
//   POST { action: 'link', path }    → { ok, url }      (Dropbox temporary link)
// 3.6.0, high-admins (and the Owner) only; everyone else stays read-only:
//   POST { action: 'upload_link', path, name, replace? } → { ok, url }  (the browser sends the file straight to Dropbox, ≤150 MB)
//   POST { action: 'mkdir', path, name } · { action: 'move', from, to } · { action: 'delete', path }  (delete = Dropbox's
//   deleted files, restorable there). Uploading needs the files.content.write permission on the Dropbox app.
// Secrets (Supabase → Edge Functions → Secrets):
//   DROPBOX_APP_KEY, DROPBOX_APP_SECRET   from your Dropbox app (dropbox.com/developers/apps → Create app → Scoped access,
//                                         Full Dropbox; permissions files.metadata.read + files.content.read)
//   DROPBOX_REFRESH_TOKEN                 made once with the app's OAuth flow (token_access_type=offline)
//   DROPBOX_ROOT (optional)               the team folder, default "/Apoji Team Files". Nothing outside it is shown.
// Deploy: supabase functions deploy team-files --no-verify-jwt   (it checks the sign-in itself: admins only)
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const URL_ = Deno.env.get('SUPABASE_URL')!, SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const KEY = Deno.env.get('DROPBOX_APP_KEY') || '', SECRET = Deno.env.get('DROPBOX_APP_SECRET') || '', REFRESH = Deno.env.get('DROPBOX_REFRESH_TOKEN') || '';
const ROOT = ('/' + (Deno.env.get('DROPBOX_ROOT') || 'Apoji Team Files').replace(/^\/+|\/+$/g, '')).replace(/^\/$/, '');
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

let token = { v: '', until: 0 };
async function access() {
  if (token.v && Date.now() < token.until - 60e3) return token.v;
  const r = await fetch('https://api.dropboxapi.com/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + btoa(`${KEY}:${SECRET}`) },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: REFRESH }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error('Dropbox didn\'t accept the app keys (' + (j.error_description || j.error || r.status) + ').');
  token = { v: j.access_token, until: Date.now() + (+j.expires_in || 3600) * 1000 }; return token.v;
}
async function dbx(endpoint: string, body: unknown) {
  const r = await fetch('https://api.dropboxapi.com/2/' + endpoint, { method: 'POST', headers: { Authorization: 'Bearer ' + await access(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const t = await r.text(); let j: any = {}; try { j = JSON.parse(t); } catch { j = { error_summary: t.slice(0, 200) }; }
  if (!r.ok) throw new Error(/not_found/.test(j.error_summary || '') ? 'That folder or file isn\'t there any more.' : 'Dropbox: ' + (j.error_summary || r.status));
  return j;
}
// a path inside the team folder only ("" = the team folder itself); no going up with ..
function inside(p: unknown) {
  const rel = String(p || '').replace(/\\/g, '/').split('/').filter(x => x && x !== '.').join('/');
  if (rel.split('/').some(x => x === '..')) throw new Error('Bad path.');
  return { full: rel ? `${ROOT}/${rel}` : ROOT, rel };
}
const relOf = (lower: string, display: string) => { const d = display || lower; return d.toLowerCase().startsWith(ROOT.toLowerCase()) ? d.slice(ROOT.length).replace(/^\/+/, '') : d.replace(/^\/+/, ''); };
const entry = (e: any) => ({ name: e.name, path: relOf(e.path_lower, e.path_display), kind: e['.tag'] === 'folder' ? 'folder' : 'file', size: e.size || 0, modified: e.server_modified || e.client_modified || null });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, error: 'POST only' }, 405);
  try {
    const admin = createClient(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
    const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: who } = await admin.auth.getUser(jwt);
    if (!who?.user) return json({ ok: false, error: 'Sign in again.' }, 401);
    const { data: role } = await admin.from('admin_roles').select('level').eq('user_id', who.user.id).maybeSingle();
    if (!role) return json({ ok: false, error: 'Admins only.' }, 403);
    if (!KEY || !SECRET || !REFRESH) return json({ ok: false, error: 'setup', message: 'Team Files isn\'t connected to Dropbox yet. Set DROPBOX_APP_KEY, DROPBOX_APP_SECRET and DROPBOX_REFRESH_TOKEN in Supabase → Edge Functions → Secrets.' });
    const b = await req.json().catch(() => ({}));
    const canEdit = role.level === 'high-admin';
    const log = (action: string, details: Record<string, unknown>) => admin.from('moderation_log').insert({ action, performed_by: who.user.id, details });
    const name = (n: unknown) => { const v = String(n || '').trim(); if (!v || v.length > 200 || /[\\/:*?"<>|]/.test(v) || v === '.' || v === '..') throw new Error('Pick a different name (no / \\ : * ? " < > |).'); return v; };
    const writeErr = (e: Error) => /missing_scope|files\.content\.write/.test(e.message) ? new Error('The Dropbox app needs the files.content.write permission (Permissions tab → tick it → Submit), then a new refresh token.') : e;
    if (['upload_link', 'mkdir', 'move', 'delete'].includes(b.action)) {
      if (!canEdit) return json({ ok: false, error: 'Only high-admins and the Owner can change Team Files.' }, 403);
      try {
        if (b.action === 'upload_link') {
          const { full } = inside(b.path), file = `${full}/${name(b.name)}`;
          const j = await dbx('files/get_temporary_upload_link', { commit_info: { path: file, mode: b.replace ? 'overwrite' : 'add', autorename: !b.replace, mute: false }, duration: 3600 });
          await log('team_file_upload', { path: file.slice(0, 300), replace: !!b.replace });
          return json({ ok: true, url: j.link });
        }
        if (b.action === 'mkdir') { const { full } = inside(b.path), p = `${full}/${name(b.name)}`; await dbx('files/create_folder_v2', { path: p, autorename: false }); await log('team_file_mkdir', { path: p.slice(0, 300) }); return json({ ok: true }); }
        if (b.action === 'move') {
          const from = inside(b.from), to = inside(b.to); if (!from.rel || !to.rel) throw new Error('Pick a file or folder inside Team Files.');
          await dbx('files/move_v2', { from_path: from.full, to_path: to.full, autorename: false }); await log('team_file_move', { from: from.full.slice(0, 300), to: to.full.slice(0, 300) }); return json({ ok: true });
        }
        if (b.action === 'delete') { const { full, rel } = inside(b.path); if (!rel) throw new Error('The team folder itself can\'t be deleted.'); await dbx('files/delete_v2', { path: full }); await log('team_file_delete', { path: full.slice(0, 300) }); return json({ ok: true }); }
      } catch (e) { throw writeErr(e as Error); }
    }
    if (b.action === 'list') {
      const { full, rel } = inside(b.path);
      let j = await dbx('files/list_folder', { path: full, recursive: false, limit: 500 }), all = [...j.entries];
      while (j.has_more && all.length < 2000) { j = await dbx('files/list_folder/continue', { cursor: j.cursor }); all = all.concat(j.entries); }
      const entries = all.filter((e: any) => e['.tag'] !== 'deleted' && e.name !== '.DS_Store' && e.name !== 'node_modules').map(entry)
        .sort((x: any, y: any) => (x.kind === 'folder' ? 0 : 1) - (y.kind === 'folder' ? 0 : 1) || x.name.localeCompare(y.name));
      return json({ ok: true, path: rel, entries, canEdit });
    }
    if (b.action === 'search') {
      const q = String(b.q || '').trim().slice(0, 100); if (q.length < 2) return json({ ok: true, entries: [] });
      const j = await dbx('files/search_v2', { query: q, options: { path: ROOT || '', max_results: 60, file_status: 'active' } });
      const entries = (j.matches || []).map((m: any) => m.metadata?.metadata).filter((e: any) => e && !/\/node_modules\//i.test(e.path_lower || '')).map(entry);
      return json({ ok: true, entries });
    }
    if (b.action === 'link') {
      const { full } = inside(b.path);
      const j = await dbx('files/get_temporary_link', { path: full });
      await admin.from('moderation_log').insert({ action: 'team_file_download', performed_by: who.user.id, details: { path: full.slice(0, 300) } });
      return json({ ok: true, url: j.link, name: j.metadata?.name || '' });
    }
    return json({ ok: false, error: 'Unknown action.' }, 400);
  } catch (e) {
    return json({ ok: false, error: String((e as Error)?.message || e).slice(0, 300) }, 200);
  }
});
