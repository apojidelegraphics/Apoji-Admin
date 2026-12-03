// Apoji Admin 3.6.0: Team Files uploads and changes (high-admins only), Menu order with classic models, Nexus at Home
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pkg = JSON.parse(R('package.json')), v = R('v360.js'), tf = R('v351.js'), v35 = R('v35.js'), admin = R('admin.js'), fn = R('supabase/functions/team-files/index.ts');
let n = 0; const ok = (name, f) => { f(); n++; console.log('  ✓ ' + name); };
ok('version 3.6.0, v360.js loaded after v351.js and cached', () => {
  assert.ok(require('./_version').atLeast('3.6.0')); assert.ok(admin.includes("VERSION: '" + pkg.version + "'") && R('sw.js').includes('apoji-admin-v' + pkg.version) && R('sw.js').includes("'./v360.js'") && R('README.md').includes('## 3.6.0'));
  const ix = R('index.html'); assert.ok(ix.indexOf('src="v360.js"') > ix.indexOf('src="v351.js"')); new vm.Script(v); new vm.Script(tf); new vm.Script(v35);
});
ok('3.6.1: the upload progress bar has its own class, so the search bar keeps its size', () => {
  assert.doesNotMatch(R('admin.css'), /\.tf-bar \{ height/); assert.match(R('admin.css'), /\.tf-pbar \{ height: 6px/); assert.match(tf, /class="tf-pbar"/); assert.match(tf, /class="row tf-bar"/);
});
ok('Team Files: upload (button + drag-and-drop, progress, ≤150 MB, replace or keep both), new folder, rename, move, delete', () => {
  assert.match(tf, /action: 'upload_link'/); assert.match(tf, /new XMLHttpRequest\(\)/); assert.match(tf, /x\.upload\.onprogress/); assert.match(tf, /ondrop/); assert.match(tf, /150 \* 1024 \* 1024/);
  assert.match(tf, /action: 'mkdir'/); assert.match(tf, /action: 'move'/); assert.match(tf, /action: 'delete'/); assert.match(tf, /TF\.canEdit/); assert.doesNotMatch(tf, /window\.prompt/);
});
ok('team-files function: changes only for high-admins, inside the team folder, logged; delete is restorable', () => {
  assert.match(fn, /const canEdit = role\.level === 'high-admin'/); assert.match(fn, /if \(!canEdit\) return json\(\{ ok: false, error: 'Only high-admins and the Owner/);
  assert.match(fn, /files\/get_temporary_upload_link/); assert.match(fn, /mode: b\.replace \? 'overwrite' : 'add', autorename: !b\.replace/); assert.match(fn, /files\/create_folder_v2/); assert.match(fn, /files\/move_v2/); assert.match(fn, /files\/delete_v2/);
  for (const a of ['team_file_upload', 'team_file_mkdir', 'team_file_move', 'team_file_delete']) assert.match(fn, new RegExp(a));
  assert.match(fn, /The team folder itself can\\'t be deleted/); assert.match(fn, /files\.content\.write/); assert.match(fn, /entries, canEdit/);
});
ok('Menu order: every agent and classic model, classic ones keep their prompt name', () => {
  assert.match(v35, /admin_agent_order_set_v2/); assert.match(v35, /prompt_name: ag\.promptName \|\| ag\.name/); assert.match(v35, /CLASSIC MODELS SECTION/); assert.match(v35, /classicList\(\)/);
});
ok('Nexus at Home page: counts only, smart home beta switch, Home Supabase help', () => {
  assert.ok(admin.includes("['home', '⌂', 'Nexus at Home']")); assert.match(v, /admin_home_overview/); assert.match(v, /key: 'smart_home'/); assert.match(v, /home-supabase\.sql/); assert.match(v, /counts only/);
});
console.log(`\n${n} 3.6.0 checks passed`);
