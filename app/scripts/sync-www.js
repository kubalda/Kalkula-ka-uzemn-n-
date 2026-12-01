// Zkopíruje webovou kalkulačku (../web) do www/ – jediný zdroj kódu pro web, Windows i Android.
'use strict';
const fs = require('fs');
const path = require('path');
const SRC = path.resolve(__dirname, '..', '..', 'web');
const DST = path.resolve(__dirname, '..', 'www');
const ITEMS = ['index.html', 'app.js', 'calc-core.js', 'pixel-covers.js', 'model-editor.js', 'scene.js', 'styles.css', 'version.js', 'update.json', 'vendor', 'images'];
fs.rmSync(DST, { recursive: true, force: true });
fs.mkdirSync(DST, { recursive: true });
for (const it of ITEMS) fs.cpSync(path.join(SRC, it), path.join(DST, it), { recursive: true });
console.log('www/ synchronizováno z', SRC);
