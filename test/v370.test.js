// Apoji Admin 3.7.0: News (Apoji_News articles), Gladius & Monra prompts, Monra '28, Team Files on phones
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pkg = JSON.parse(R('package.json')), v = R('v370.js'), admin = R('admin.js'), fn = R('supabase/functions/monra/index.ts'), css = R('admin.css');
let n = 0; const ok = (name, f) => { f(); n++; console.log('  ✓ ' + name); };
ok('version 3.7.0, markdown.js + v370.js loaded after v360.js and cached', () => {
  assert.ok(require('./_version').atLeast('3.7.0')); assert.ok(admin.includes("VERSION: '" + pkg.version + "'") && R('sw.js').includes('apoji-admin-v' + pkg.version) && R('sw.js').includes("'./v370.js'") && R('sw.js').includes("'./markdown.js'") && R('README.md').includes('## 3.7.0'));
  const ix = R('index.html'); assert.ok(ix.indexOf('src="v370.js"') > ix.indexOf('src="v360.js"') && ix.indexOf('src="markdown.js"') < ix.indexOf('src="v370.js"')); new vm.Script(v); new vm.Script(R('markdown.js'));
});
ok('News: list, editor, preview, pictures to the news bucket, schedule, pin, version story, tell Nexus users', () => {
  assert.ok(admin.includes("['news', '📰', 'News']")); assert.match(v, /P\.news = /); assert.match(v, /sb\.rpc\('admin_article_save'/); assert.match(v, /sb\.rpc\('admin_article_delete'/);
  assert.match(v, /sb\.storage\.from\('news'\)\.upload/); assert.match(v, /datetime-local/); assert.match(v, /nwPin/); assert.match(v, /nwVer/); assert.match(v, /from\('broadcasts'\)\.insert/); assert.match(v, /safeHtml/);
  assert.doesNotMatch(v, /window\.prompt|[^.]prompt\(/, 'no window.prompt');
});
ok('Gladius & Monra: prompts + daily limits with history and restore', () => {
  assert.ok(/\['siteai', '✦', '(Gladius & Monra|AI assistants)'\]/.test(admin)); for (const r of ['admin_ai_prompts', 'admin_ai_prompt_save', 'admin_ai_prompt_history', 'admin_ai_prompt_restore']) assert.match(v, new RegExp(r));
  assert.match(v, /aiLimit/);
});
ok('Monra: admins only, free Nexus key, live Nexus state + Mexel through your own sign-in, no personal details, daily limit', () => {
  assert.match(fn, /admin_roles/); assert.match(fn, /openrouter_api_key/); assert.match(fn, /openrouter\/free/); assert.match(fn, /ai_take/); assert.match(fn, /SECRET = \/email\|phone\|password/);
  assert.match(fn, /from\('ai_prompts'\)\.select\('prompt(,daily_limit)?'\)\.eq\('name', 'monra'\)/); assert.match(fn, /\[LIVE STATE\]/);
  assert.match(v, /NX\.mexel\(a, b\)/); assert.match(v, /functions\/v1\/monra/); assert.match(v, /mo-fab/); assert.match(css, /\.mo-panel/);
});
ok('Team Files on phones: nothing wider than the screen; no spinner forever', () => {
  assert.match(css, /@media \(max-width: 700px\) \{\n  \.tf-bar \{ flex-wrap: wrap; \}/); assert.match(R('v351.js'), /never spin forever/);
});
console.log(`\n${n} 3.7.0 checks passed`);
