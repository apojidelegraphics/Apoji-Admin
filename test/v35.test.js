// Apoji Admin 3.5.0: Agent Settings (every agent's look and access), Axiom's look, Solis on API usage, done plans aren't late
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pkg = JSON.parse(R('package.json')), v = R('v35.js'), sql = R('supabase/apoji-admin-3.5.sql'), admin = R('admin.js');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✓ ' + name); };
ok('version 3.5.0, loaded after v342.js and cached', () => {
  assert.ok(require('./_version').atLeast('3.5.0')); assert.ok(admin.includes("VERSION: '" + pkg.version + "'") && R('sw.js').includes('apoji-admin-v' + pkg.version) && R('sw.js').includes("'./v35.js'") && R('README.md').includes('## 3.5.0'));   // 3.5.1 moved on
  const ix = R('index.html'); assert.ok(ix.indexOf('src="v35.js"') > ix.indexOf('src="v342.js"')); new vm.Script(v);
});
ok('Agent prompts is now Agent Settings', () => {
  assert.ok(admin.includes("['prompts', '✍', 'Agent Settings']") && R('extras.js').includes("['prompts', '✍', 'Agent Settings']") && R('v19.js').includes('<h1>✍ Agent Settings</h1>'));
  assert.ok(!/['"]Agent prompts['"]/.test(admin + R('extras.js')));
});
ok('every agent (classic models too) gets color, gradient, tagline, tier, free chats, who sees it, BETA', () => {
  for (const k of ['data-f="c1"', 'data-f="c2"', 'data-f="useg"', 'data-f="tag"', 'data-f="tier"', 'data-f="stage"', 'data-f="beta"', "sb.rpc('admin_agent_setting_set', args)", 'p_gradient: l.gradient', 'p_prompt_name: ag.promptName']) assert.ok(v.includes(k), k);
  const sb = { NX: { sb: {}, $: () => null, esc: s => s, ago: () => '', toast() {}, A: {}, pages: {} } }; sb.window = sb; vm.runInNewContext(v, sb);
  const { agentOf } = sb.NX.agentSettings;
  assert.strictEqual(agentOf('Nexus 28 Solis').key, 'solis'); assert.strictEqual(agentOf('Nexus 28 Paragon').key, 'paragon');
  const c = agentOf('Nexus -9.2o Hailos'); assert.ok(c.classic && c.key === 'classic:nexus-9-2o-hailos' && c.promptName === 'Nexus -9.2o Hailos' && /^[a-z0-9][a-z0-9:_-]{1,39}$/.test(c.key));
  for (const k of ['add column if not exists color', 'add column if not exists gradient', 'add column if not exists tagline', 'add column if not exists prompt_name', "if ax then", 'public.apex_can_manage()']) assert.ok(sql.includes(k), k);
});
ok("Axiom's page: Axiom's look (access stays in Axiom's controls)", () => {
  assert.ok(v.includes("mount(host, { key: 'axiom', ...CORE.axiom }, { axiomPage: true })") && v.includes("$('main').querySelector('.ax-lock')"));
  assert.ok(sql.includes("case when ax then null else nullif(p_tier, '') end") && sql.includes("case when ax then 'all' else"));
});
ok('API usage: Solis and Solis pictures', () => {
  const p = R('v27.js'); assert.ok(p.includes('id="pmS"') && p.includes('id="pmSI"') && p.includes("solis_image: $('pmSI').value.trim()") && p.includes("output_modalities || []).includes('image')"));
});
ok('done and released plans are never late', () => {
  const p = R('v26.js'); assert.ok(p.includes("const finished = p => p && ['released', 'done'].includes(p.status);") && p.includes('${days(p.target_date, p)}') && p.includes('!finished(p) && new Date(p.target_date'));
});
console.log(`v3.5: ${n} passed`);
