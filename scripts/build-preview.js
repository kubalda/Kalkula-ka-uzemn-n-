// Sestaví náhled kalkulačky pro claude.ai (artefakt) do preview/ – ze stejného kódu jako aplikace.
// Rozdíly: bez značky ČEZ, tisk vypnutý (v náhledu nefunguje), bez vlastního <html>/<head>/<body>.
'use strict';
const fs = require('fs');
const path = require('path');
const WEB = path.resolve(__dirname, '..', 'web');
const OUT = path.resolve(__dirname, '..', 'preview');
fs.rmSync(OUT, { recursive: true, force: true });
for (const it of ['app.js', 'calc-core.js', 'pixel-covers.js', 'model-editor.js', 'scene.js', 'styles.css', 'version.js', 'vendor', 'images']) {
  fs.cpSync(path.join(WEB, it), path.join(OUT, it), { recursive: true });
}
const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
const head = html.match(/<head>([\s\S]*?)<\/head>/)[1]
  .replace(/<meta[^>]*>\s*/g, '')
  .replace(/<title>[\s\S]*?<\/title>/, '<title>Kalkulačka uzemnění</title>')
  .replace('<script defer src="version.js"></script>', '<script>window.KALK_NAHLED = true;</script>\n    <script defer src="version.js"></script>');
let body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/)[1]
  .replace('<span class="brand-blue">ČEZ</span><span class="brand-yellow">⚡</span><span class="brand-text">uzemnění</span>',
           '<span class="brand-text">Kalkulačka uzemnění</span>')
  .replace(/<span class="brand-blue" style="[^"]*">ČEZ<\/span><span style="[^"]*">⚡<\/span>/, '');
body = body.split('<a href="../" class="pm-link">← Projekt Manager</a>').join('');
if (/ČEZ<\/span>|⚡<\/span>/.test(body)) throw new Error('Značka ČEZ v náhledu zůstala');
const out = `${head.trim()}\n<style>:root { color-scheme: light; } body { margin: 0; }</style>\n${body.trim()}\n`;
fs.writeFileSync(path.join(OUT, 'index.html'), out);
const files = [];
(function walk(rel) {
  const abs = path.join(OUT, rel);
  if (fs.statSync(abs).isDirectory()) fs.readdirSync(abs).forEach((f) => walk(rel ? `${rel}/${f}` : f));
  else if (rel !== 'index.html') files.push(rel);
})('');
fs.writeFileSync(path.join(OUT, 'files.json'), JSON.stringify(files));
console.log('preview/ hotovo,', files.length, 'souborů');
