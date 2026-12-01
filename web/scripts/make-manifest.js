// Vytvoří web/version.js a web/update.json (verze + SHA-256 všech souborů aplikace).
// Aplikace (Windows/Android) si update.json stahují z GitHubu a podle něj se aktualizují.
// Použití: node scripts/make-manifest.js   (verze se bere z web/package.json)
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const WEB = path.resolve(__dirname, '..');
// Minimální verze „obalu“ aplikace (Electron/Android), kterou tato webová verze potřebuje.
// Zvýšit jen při změně nativní části – starší aplikace pak ohlásí „nutná nová instalace“.
const MIN_SHELL = 1;
const RUNTIME = ['index.html', 'app.js', 'calc-core.js', 'pixel-covers.js', 'model-editor.js', 'scene.js', 'styles.css', 'version.js', 'vendor', 'images'];

const version = JSON.parse(fs.readFileSync(path.join(WEB, 'package.json'), 'utf8')).version;
fs.writeFileSync(path.join(WEB, 'version.js'),
  `// Generováno scripts/make-manifest.js – neupravovat ručně.\nwindow.KALK_VERZE = '${version}';\n`);

const files = {};
function walk(rel) {
  const abs = path.join(WEB, rel);
  if (fs.statSync(abs).isDirectory()) {
    for (const f of fs.readdirSync(abs).sort()) walk(path.posix.join(rel, f));
  } else {
    files[rel] = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
  }
}
RUNTIME.forEach(walk);
const manifest = { version, minShell: MIN_SHELL, date: new Date().toISOString().slice(0, 10), files };
fs.writeFileSync(path.join(WEB, 'update.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`update.json: verze ${version}, ${Object.keys(files).length} souborů`);
