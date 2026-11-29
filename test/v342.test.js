// Apoji Admin 3.4.2: model settings, the Axiom page password, terms history, the free AI key meter
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pkg = JSON.parse(R('package.json')), v = R('v342.js'), sql = R('supabase/apoji-admin-3.4.2.sql');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✓ ' + name); };
ok('loaded after v34.js and cached', () => {
  const ix = R('index.html'); assert.ok(ix.indexOf('src="v342.js"') > ix.indexOf('src="v34.js"')); assert.ok(R('sw.js').includes("'./v342.js'"));
  new vm.Script(v); assert.ok(R('README.md').includes('## 3.4.2'));
});
ok('Model settings: tier, free chats, who sees it, BETA label; Axiom stays on its own page', () => {
  for (const k of ["sb.rpc('admin_agent_settings')", "'admin_agent_setting_set'", "'admin_agent_setting_reset'", "['solis', \"Nexus '28 Solis\", 'ultra'", 'data-f="stage"', 'data-f="beta"', 'href="#axiom"']) assert.ok(v.includes(k), k);
  for (const k of ['create table if not exists public.agent_settings', 'agent_settings_read', "if a = 'axiom' then raise", "admin_has_perm('models'", 'try_agent_limit', "cfg->>'tier' = 'ultra'", "'models']))"]) assert.ok(sql.includes(k), k);
  assert.ok(R('v23.js').includes("models: ['◆ Model settings'"));
});
ok('Axiom page password: checked by the server, set by the Owner, separate from the chat passphrase', () => {
  assert.ok(v.includes("sb.rpc('admin_axiom_lock_check'") && v.includes("sb.rpc('admin_axiom_lock_set'") && v.includes("sessionStorage.setItem('axUnlock'") && v.includes('isOwner()'));
  assert.ok(sql.includes("extensions.crypt(coalesce(p_pass, ''), h) = h") && sql.includes("gen_salt('bf', 10)") && sql.includes('Only the Owner can set') && sql.includes("recent >= 8"));
  assert.ok(!/create policy[^;]*admin_axiom_lock\b/.test(sql), 'nobody can read the hash');
});
ok('Terms history: versions, what changed, accepted counts, older texts', () => {
  const g = {}; vm.runInNewContext(R('terms-data.js'), g); const T = g.NexusTerms.TERMS;
  assert.ok(Array.isArray(T.history) && T.history[0].version === T.version && T.history.every(h => h.changes.length));
  assert.ok(v.includes("sb.rpc('terms_version_record'") && v.includes("sb.rpc('admin_terms_history')") && v.includes('data-thv'));
  assert.ok(sql.includes('create table if not exists public.terms_versions') && sql.includes('function public.admin_terms_history()'));
});
ok('screenshots: info icon, green on the left of the free AI key meter', () => {
  assert.ok(R('icons.js').includes("'ℹ': 'info'") && R('icons.js').includes("'📖': 'book'"));
  assert.ok(/\.hx-meter i \{[^}]*linear-gradient\(90deg, #3ddc84/.test(R('admin.css')));
});
console.log(`v3.4.2: ${n} passed`);
