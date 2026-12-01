// Test aktualizací Electron aplikace proti lokálnímu „GitHubu“ (http server).
// Spuštění (Linux): xvfb-run -a node scripts/test-update.js
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const http = require('http');
const { execFileSync } = require('child_process');
const { _electron: electron } = require('playwright');

const WEB = path.resolve(__dirname, '..', '..', 'web');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'kalk-upd-'));
let served = null;
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
  const f = path.join(served, rel);
  if (!f.startsWith(served) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200); fs.createReadStream(f).pipe(res);
});

function makeRemote(version, mutate) {
  const dir = path.join(TMP, 'remote-' + version);
  fs.cpSync(WEB, dir, { recursive: true, filter: (s) => !/node_modules|[\\/]test[\\/]?/.test(s.slice(WEB.length)) });
  const pj = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'));
  pj.version = version; fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify(pj));
  if (mutate === 'broken') fs.writeFileSync(path.join(dir, 'app.js'), 'throw new Error("rozbitá verze");');
  execFileSync(process.execPath, [path.join(dir, 'scripts', 'make-manifest.js')]);
  if (mutate === 'tampered') fs.appendFileSync(path.join(dir, 'calc-core.js'), '\n// podvržená změna');
  return dir;
}

const env = Object.assign({}, process.env, {
  XDG_CONFIG_HOME: path.join(TMP, 'config'),       // izolovaná userData
  KALK_UPDATE_BASE: 'http://127.0.0.1:8765/',
  KALK_READY_TIMEOUT: '4000'
});
async function launch() {
  const app = await electron.launch({ args: [path.join(__dirname, '..'), '--no-sandbox'], executablePath: require('electron'), env });
  const win = await app.firstWindow();
  await win.waitForSelector('.app-version');
  return { app, win };
}
const ver = (win) => win.textContent('.app-version');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
function check(cond, msg) { console.log(`${cond ? 'OK  ' : 'FAIL'} ${msg}`); if (!cond) fails++; }

(async () => {
  await new Promise((r) => server.listen(8765, '127.0.0.1', r));
  const r201 = makeRemote('2.0.1'), r202 = makeRemote('2.0.2', 'broken'), r203 = makeRemote('2.0.3', 'tampered');

  // A: nová verze → banner → načíst
  served = r201;
  let { app, win } = await launch();
  check((await ver(win)).includes('2.0.0'), 'A: start na vestavěné verzi 2.0.0');
  await win.waitForSelector('.update-banner', { timeout: 15000 });
  check((await win.textContent('.update-banner')).includes('2.0.1'), 'A: oznámení o verzi 2.0.1');
  await win.click('.update-banner .primary-btn');
  await win.waitForFunction(() => /2\.0\.1/.test(document.querySelector('.app-version')?.textContent || ''), null, { timeout: 15000 });
  check(true, 'A: po „Načíst teď“ běží 2.0.1');
  await app.close();

  // B: restart → rovnou 2.0.1
  ({ app, win } = await launch());
  check((await ver(win)).includes('2.0.1'), 'B: po restartu rovnou 2.0.1');
  await sleep(1500);
  await app.close();

  // C: rozbitá 2.0.2 → pojistka → návrat k 2.0.1
  served = r202;
  ({ app, win } = await launch());
  await win.waitForSelector('.update-banner', { timeout: 15000 });
  await win.click('.update-banner .primary-btn');
  await sleep(6500); // > KALK_READY_TIMEOUT
  win = (await app.windows())[0];
  await win.waitForSelector('.app-version', { timeout: 15000 });
  check((await ver(win)).includes('2.0.1'), 'C: rozbitá 2.0.2 → automatický návrat k 2.0.1');
  await win.waitForSelector('.update-banner', { timeout: 10000 });
  check((await win.textContent('.update-banner')).includes('nepodařilo spustit'), 'C: oznámení o návratu');
  await app.close();

  // D: rozbitá verze se znovu nenabízí
  ({ app, win } = await launch());
  await sleep(3000);
  check((await ver(win)).includes('2.0.1') && (await win.locator('.update-banner').count()) === 0, 'D: 2.0.2 se znovu nenabízí, běží 2.0.1');
  await app.close();

  // E: podvržený soubor (nesedí SHA-256) → odmítnuto
  served = r203;
  ({ app, win } = await launch());
  await sleep(4000);
  check((await ver(win)).includes('2.0.1') && (await win.locator('.update-banner').count()) === 0, 'E: podvržená 2.0.3 odmítnuta (hash nesouhlasí)');
  await app.close();

  server.close();
  fs.rmSync(TMP, { recursive: true, force: true });
  console.log(fails ? `\n${fails} test(ů) selhalo` : '\nVšechny testy aktualizací prošly');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
