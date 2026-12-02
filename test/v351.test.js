// Apoji Admin 3.5.1: Team Files (Dropbox), Menu order for Nexus's agent menu, the Windows title bar follows the theme
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pkg = JSON.parse(R('package.json')), v = R('v351.js'), v35 = R('v35.js'), admin = R('admin.js'), fn = R('supabase/functions/team-files/index.ts');
let n = 0; const ok = (name, fn) => { fn(); n++; console.log('  ✓ ' + name); };
ok('version 3.5.1, v351.js loaded after v35.js and cached', () => {
  assert.match(pkg.version, /^3\.(5\.1|[67]\.\d+)$/); assert.ok(admin.includes("VERSION: '" + pkg.version + "'") && R('sw.js').includes('apoji-admin-v' + pkg.version) && R('sw.js').includes("'./v351.js'") && R('README.md').includes('## 3.5.1'));   // 3.6.0 moved on
  const ix = R('index.html'); assert.ok(ix.indexOf('src="v351.js"') > ix.indexOf('src="v35.js"')); new vm.Script(v);
});
ok('Team Files page: in the sidebar, browse, search, download', () => {
  assert.ok(admin.includes("['files', '📁', 'Team Files']"));
  assert.match(v, /P\.files\s*=/); assert.match(v, /'list'/); assert.match(v, /'search'/); assert.match(v, /'link'/); assert.match(v, /team-files/);
});
ok('team-files Edge Function: admins only, stays inside the team folder, Dropbox refresh token', () => {
  assert.match(fn, /admin_roles/); assert.match(fn, /DROPBOX_REFRESH_TOKEN/); assert.match(fn, /DROPBOX_ROOT/); assert.match(fn, /\.\./);
  assert.match(fn, /get_temporary_link/); assert.match(fn, /search_v2/); assert.match(fn, /moderation_log/);
  assert.doesNotMatch(fn, /sl\.[A-Za-z0-9_-]{20,}|DROPBOX_REFRESH_TOKEN\s*=\s*['"][^'"]/, 'no secrets in the code');
});
ok('Menu order on Agent Settings saves through admin_agent_order_set', () => {
  assert.match(v35, /admin_agent_order_set/); assert.match(v35, /p_order/); assert.match(v35, /nexus-v4\.(4\.4|5\.0)\.sql/);
});
ok('Windows title bar follows the theme', () => {
  assert.match(admin, /apojiDesktop\?\.titleBar\?\.\(/); assert.match(R('electron/preload.js'), /titleBar:/); assert.match(R('electron/main.js'), /setTitleBarOverlay/);
});
console.log(`\n${n} 3.5.1 checks passed`);
