// Apoji Admin 3.8.1: the shop list and orb drawings match Nexus '28 4.8.0
const assert = require('assert'), fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const pkg = require('../package.json');
assert.ok(require('./_version').atLeast('3.8.1'));
assert.ok(R('admin.js').includes("VERSION: '" + pkg.version + "'") && R('sw.js').includes('apoji-admin-v' + pkg.version));
const cos = require('../cosmetics.js');
for (const k of ['halo', 'sonar', 'gyro', 'globe', 'neural', 'arc', 'storm', 'singularity']) { assert.ok(cos.item('skin:' + k)?.price > 0, k); assert.ok(R('orb.js').includes(`'${k}'`), k + ' drawn'); }
assert.match(R('orb.js'), /setDetail\(on\)/);
const nexus = path.join(__dirname, '../../nexus-desktop'); if (fs.existsSync(nexus)) { assert.strictEqual(R('orb.js'), fs.readFileSync(path.join(nexus, 'docs/companion/orb.js'), 'utf8')); assert.strictEqual(R('cosmetics.js'), fs.readFileSync(path.join(nexus, 'renderer/cosmetics.js'), 'utf8')); }
console.log('  ✓ 3.8.1: eight new orb skins with prices and drawings, same files as Nexus 4.8.0\n\n1 3.8.1 check passed');
