// Apoji Admin 3.8.0: Crash reports, News comments, Email followers, Admin's own errors, Apoji News (no underscore)
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pkg = JSON.parse(R('package.json')), v = R('v380.js'), admin = R('admin.js');
let n = 0; const ok = (name, f) => { f(); n++; console.log('  ✓ ' + name); };
ok('version 3.8.0, v380.js loaded after v370.js and cached', () => {
  assert.ok(require('./_version').atLeast('3.8.0')); assert.ok(admin.includes("VERSION: '" + pkg.version + "'") && R('sw.js').includes('apoji-admin-v' + pkg.version) && R('sw.js').includes("'./v380.js'") && R('README.md').includes('## 3.8.0'));
  const ix = R('index.html'); assert.ok(ix.indexOf('src="v380.js"') > ix.indexOf('src="v370.js"')); new vm.Script(v);
});
ok('Crash reports: list, open/fixed/ignored, fixed in a version, notes, clean up', () => {
  assert.ok(admin.includes("['crashes', '⚠', 'Crash reports']")); assert.match(v, /P\.crashes = /); for (const r of ['admin_crash_reports', 'admin_crash_set', 'admin_crash_clear']) assert.match(v, new RegExp(r));
});
ok('News comments: reported first, show/hide/delete, reader stats', () => {
  assert.ok(admin.includes("['newscomments', '💬', 'News comments']")); assert.match(v, /P\.newscomments = /); assert.match(v, /admin_news_comments/); assert.match(v, /admin_news_comment_set/); assert.match(v, /admin_news_stats/);
});
ok('Email followers from the News editor (EmailJS, the followers of the topic who asked)', () => {
  assert.match(v, /NX\.newsEmail = /); assert.match(v, /admin_news_followers/); assert.match(v, /api\.emailjs\.com/); assert.match(R('v370.js'), /nwEmailF/);
});
ok('Apoji Admin reports its own errors (scrubbed, once per kind, 20 a session)', () => {
  assert.match(v, /sb\.rpc\('crash_report', \{ p_app: 'admin'/); assert.match(v, /<email>/); assert.match(v, /sentN >= 20/); assert.match(v, /addEventListener\('unhandledrejection'/);
});
ok('Apoji News (the new name)', () => { assert.doesNotMatch(R('v370.js'), /Apoji_News/); });
console.log(`\n${n} 3.8.0 checks passed`);
