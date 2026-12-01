// update.json musí přesně odpovídat souborům – jinak aplikace aktualizaci odmítnou.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const WEB = path.join(__dirname, '..');

test('update.json: verze = package.json, version.js, hashe sedí', () => {
  const m = JSON.parse(fs.readFileSync(path.join(WEB, 'update.json'), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(path.join(WEB, 'package.json'), 'utf8'));
  assert.strictEqual(m.version, pkg.version, 'verze v update.json ≠ package.json – spusť npm run manifest');
  assert.match(fs.readFileSync(path.join(WEB, 'version.js'), 'utf8'), new RegExp(`'${pkg.version.replace(/\./g, '\\.')}'`));
  for (const [rel, hash] of Object.entries(m.files)) {
    const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(WEB, rel))).digest('hex');
    assert.strictEqual(h, hash, `${rel}: hash nesedí – spusť npm run manifest`);
  }
  for (const f of ['index.html', 'app.js', 'calc-core.js', 'styles.css', 'version.js']) assert.ok(m.files[f], 'chybí ' + f);
});
