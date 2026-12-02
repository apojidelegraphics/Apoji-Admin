// Apoji Admin 3.7.1: Monra has no daily limit (staff); Synthara v28 Jubilance for aARgon3 (prompts, limits, try it)
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const v = R('v370.js'), admin = R('admin.js'), monra = R('supabase/functions/monra/index.ts'), sql = R('supabase/apoji-admin-3.7.1.sql');
let n = 0; const ok = (name, f) => { f(); n++; console.log('  ✓ ' + name); };
ok('version 3.7.1', () => { assert.strictEqual(JSON.parse(R('package.json')).version, '3.7.1'); assert.ok(admin.includes("VERSION: '3.7.1'") && R('sw.js').includes('apoji-admin-v3.7.1') && R('README.md').includes('## 3.7.1')); new vm.Script(v); });
ok('Monra: no daily limit (counted, never stopped)', () => {
  assert.match(monra, /p_limit: 2000000000/); assert.doesNotMatch(monra, /429/); assert.match(monra, /'X-Monra-Left': 'unlimited'/);
  assert.match(sql, /update public\.ai_prompts set daily_limit = null where name = 'monra'/); assert.match(v, /No limit · staff/); assert.match(v, /monra: 'No daily limit \(staff\)'/);
});
ok('Synthara: aARgon3 2.7\'s own settings and functions (setup, save, try as staff or customer)', () => {
  assert.match(v, /NX\.mexel\('synthara_setup'\)/); assert.match(v, /NX\.mexel\('settings_save', \{ key: 'synthara'/); assert.match(v, /\$\{staff \? 'staff' : 'checkout'\}/); assert.match(v, /action: 'synthara'/);
  assert.match(v, /data-ai="__synthara"/); assert.match(v, /function trySynthara\(q\)/); assert.match(v, /data-symode="customer"/); assert.match(R('admin.css'), /\.sy-try/); assert.match(v, /get\('stats'\)/);
  assert.ok(!fs.existsSync(path.join(__dirname, '..', 'supabase/functions/synthara')), 'no second Synthara in Nexus');
  assert.ok(admin.includes("['siteai', '✦', 'AI assistants']"));
});
console.log(`\n${n} 3.7.1 checks passed`);
