// 3.8.0: older tests check "this version or newer", so a release doesn't have to edit them.
const pkg = require('../package.json');
const atLeast = v => String(pkg.version).localeCompare(String(v), undefined, { numeric: true }) >= 0;
module.exports = { atLeast, version: pkg.version };
