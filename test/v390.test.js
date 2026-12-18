// Apoji Admin 3.9.0: the Observatory look (Admin Observatory / Admin Purple), Knowledge page, Mission control, Apoji Group names
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let n = 0; const ok = t => { n++; console.log('  ✓ ' + t); };
const pkg = require('../package.json');
assert.ok(require('./_version').atLeast('3.9.0'));
assert.ok(R('admin.js').includes("VERSION: '" + pkg.version + "'") && R('sw.js').includes('apoji-admin-v' + pkg.version));

const idx = R('index.html'), css = R('admin-observatory.css'), adm = R('admin.js');
assert.ok(idx.indexOf('admin-observatory.css') > idx.indexOf('admin.css')); assert.match(idx, /dataset\.look = JSON\.parse\(localStorage\.getItem\('nx-admin-look'\)/);
assert.ok(idx.indexOf('v390.js') > idx.indexOf('v380.js'));
assert.match(adm, /const adminThemeName = \(\) => lookNow\(\) === 'classic' \? 'Admin Purple' : 'Admin Observatory';/);
assert.match(R('pages.js'), /\$\{NX\.adminThemeName\(\)\}<\/button>/);
assert.match(css, /html\[data-look="observatory"\]:not\(\[style\*="--accent"\]\) \{\n  --accent: #a68cff;/, 'Admin Observatory is purple');
assert.match(css, /\.btn\.primary \{ background: linear-gradient\(180deg, var\(--gold\), var\(--brass\)\)/, 'with gold for the main buttons');
assert.match(css, /--starfield:/);
for (const f of ['inter-latin-400-normal', 'instrument-serif-latin-400-normal', 'jetbrains-mono-latin-500-normal']) { assert.ok(fs.existsSync(path.join(__dirname, '../fonts', f + '.woff2'))); assert.ok(css.includes(`fonts/${f}.woff2`)); }
assert.ok(pkg.build.files.includes('admin-observatory.css') && R('sw.js').includes("'./admin-observatory.css', './v390.js'"));
ok('Observatory look by default; Admin Observatory (purple + gold) or Admin Purple (Classic HUD)');

const v = R('v390.js');
assert.match(adm, /\['knowledge', '📚', 'Knowledge', 'knowledge'\]/);
for (const f of ['admin:claim', 'admin:stats', 'admin:queue', 'admin:review', 'admin:lessons', 'admin:saveLesson', 'admin:importDocs']) assert.ok(v.includes(`'${f}'`), f);
assert.ok(!/kb:list|kb:get|kb:search|exportAll/.test(v), 'never reads personal knowledge items');
assert.match(v, /const CONVEX_DEFAULT = 'https:\/\/prestigious-avocet-75\.convex\.cloud'/);
assert.match(R('pages.js'), /\['knowledge', '📚 Knowledge base'/);
ok('📚 Knowledge: Teach Nexus queue, lessons, import the guide, counts only, maintenance switch');

assert.match(v, /P\.dashboard = async/); assert.match(v, /<h2>Mission control<\/h2>/); assert.match(css, /\.mc-sky \{/);
ok('Mission control on the Dashboard');

assert.match(R('supabase/apoji-admin-3.9.sql'), /\('hindsight', 'all'/); assert.match(R('supabase/apoji-admin-3.9.sql'), /on conflict \(key\) do nothing/);
assert.match(R('pages.js'), /Apoji Admin by Apoji Delegraphics · models by Apoji Minds/); assert.match(pkg.build.copyright, /an Apoji Group company/);
assert.match(idx, /Nexus '28 · N28C · Apoji Group/);
const cos = require('../cosmetics.js'); assert.strictEqual(typeof cos.setLook, 'function');
ok('feature flags SQL, Apoji Group names, shared files from Nexus 4.9.2');
console.log(`\n${n} 3.9.0 checks passed`);
