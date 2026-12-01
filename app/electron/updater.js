'use strict';
// Aktualizace webové části aplikace z GitHubu (bez reinstalace).
// - manifest update.json (verze, minShell, SHA-256 každého souboru) z pevné adresy
// - soubory se stáhnou do userData/web-update/<verze>, každý se ověří hashem
// - pokud nová verze do 20 s nepotvrdí start (ready), vrátí se aplikace k vestavěné verzi
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SHELL = 1; // verze „obalu“ – zvýšit při změně nativní části
const UPDATE_BASE = process.env.KALK_UPDATE_BASE ||
  'https://raw.githubusercontent.com/kubalda/Kalkula-ka-uzemn-n-/main/web/';
const READY_TIMEOUT_MS = parseInt(process.env.KALK_READY_TIMEOUT || '20000', 10);

const root = () => path.join(app.getPath('userData'), 'web-update');
const statePath = () => path.join(root(), 'state.json');
const bundledDir = path.join(__dirname, '..', 'www');

function readJSON(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return null; } }
function writeState(st) { fs.mkdirSync(root(), { recursive: true }); fs.writeFileSync(statePath(), JSON.stringify(st, null, 2)); }
function state() { return Object.assign({ active: null, good: null, failed: [], lastResult: null }, readJSON(statePath()) || {}); }
function cmpVer(a, b) {
  const pa = String(a).split('.').map((n) => parseInt(n, 10) || 0), pb = String(b).split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
}
const bundledVersion = () => (readJSON(path.join(bundledDir, 'update.json')) || {}).version || '0';

/** Složka, ze které se má aplikace načíst (nejnovější platná verze). */
function activeBundle() {
  const st = state();
  if (st.active && cmpVer(st.active, bundledVersion()) > 0) {
    const dir = path.join(root(), st.active);
    if (fs.existsSync(path.join(dir, 'index.html'))) return { dir, version: st.active, updated: true };
  }
  return { dir: bundledDir, version: bundledVersion(), updated: false };
}

/** Verze potvrdila úspěšný start → zapamatovat jako poslední funkční. */
function markGood(version) {
  const st = state();
  if (st.active === version && st.good !== version) { st.good = version; writeState(st); }
}

function markFailed(version) {
  const st = state();
  if (!st.failed.includes(version)) st.failed.push(version);
  if (st.active === version) {
    // návrat k poslední funkční stažené verzi, jinak k vestavěné
    st.active = st.good && st.good !== version && fs.existsSync(path.join(root(), st.good, 'index.html')) ? st.good : null;
  }
  st.lastResult = { status: 'reverted', version };
  writeState(st);
}
function takeLastResult() { const st = state(); const r = st.lastResult; if (r) { st.lastResult = null; writeState(st); } return r; }

function safeRel(rel) {
  return typeof rel === 'string' && /^[A-Za-z0-9_\-./]+$/.test(rel) && !rel.split('/').includes('..') && !rel.startsWith('/');
}
async function get(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
  return Buffer.from(await r.arrayBuffer());
}

/** Zkontroluje GitHub; novější verzi stáhne a ověří. Vrací {status, version}. */
async function check(currentVersion) {
  const m = JSON.parse((await get(UPDATE_BASE + 'update.json?t=' + Date.now())).toString('utf8'));
  if (!m || !m.version || !m.files) return { status: 'none' };
  if (cmpVer(m.version, currentVersion) <= 0) return { status: 'none', version: m.version };
  const st = state();
  if (st.failed.includes(m.version)) return { status: 'none', version: m.version };
  if ((m.minShell || 1) > SHELL) return { status: 'needs-install', version: m.version };
  const final = path.join(root(), m.version);
  if (!fs.existsSync(path.join(final, 'index.html'))) {
    const tmp = final + '.tmp';
    fs.rmSync(tmp, { recursive: true, force: true });
    for (const [rel, hash] of Object.entries(m.files)) {
      if (!safeRel(rel) || !/^[0-9a-f]{64}$/.test(hash)) throw new Error('Neplatný manifest: ' + rel);
      const buf = await get(UPDATE_BASE + rel.split('/').map(encodeURIComponent).join('/'));
      const h = crypto.createHash('sha256').update(buf).digest('hex');
      if (h !== hash) throw new Error('Nesouhlasí kontrolní součet: ' + rel);
      const out = path.join(tmp, ...rel.split('/'));
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, buf);
    }
    fs.writeFileSync(path.join(tmp, 'update.json'), JSON.stringify(m, null, 2));
    fs.rmSync(final, { recursive: true, force: true });
    fs.renameSync(tmp, final);
  }
  st.active = m.version;
  writeState(st);
  // úklid starých stažených verzí
  for (const d of fs.readdirSync(root())) {
    if (d !== m.version && d !== st.good && d !== 'state.json') fs.rmSync(path.join(root(), d), { recursive: true, force: true });
  }
  return { status: 'ready', version: m.version };
}

module.exports = { SHELL, READY_TIMEOUT_MS, activeBundle, check, markGood, markFailed, takeLastResult, bundledDir };
