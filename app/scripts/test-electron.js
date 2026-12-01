// Test Electron aplikace (Linux, stejný kód jako Windows): formulář → protokol → Uložit PDF.
'use strict';
const path = require('path');
const fs = require('fs');
const { _electron: electron } = require('playwright');
const OUT = process.argv[2];
(async () => {
  const app = await electron.launch({ args: [path.join(__dirname, '..'), '--no-sandbox'], executablePath: require('electron') });
  const pdfPath = path.join(OUT, 'electron-protokol.pdf');
  await app.evaluate(({ dialog }, p) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: p }); }, pdfPath);
  await app.evaluate(({ shell }) => { shell.openPath = async () => ''; });
  const win = await app.firstWindow();
  const errors = [];
  win.on('pageerror', (e) => errors.push(String(e)));
  await win.waitForSelector('#calc-btn');
  await win.evaluate(() => localStorage.clear());
  await win.reload();
  const pm = await win.locator('.pm-link').count();
  const rows = win.locator('#rho-a-rows .rho-row');
  const vals = [[1, 500], [3, 250], [5, 150]];
  for (let i = 0; i < 3; i++) { await rows.nth(i).locator('input').nth(0).fill(String(vals[i][0])); await rows.nth(i).locator('input').nth(1).fill(String(vals[i][1])); }
  await win.uncheck('#use-k');
  await win.selectOption('#ts-typ', 'dts_1sloup');
  await win.locator('.picker-card').nth(2).click();
  await win.fill('#dim-Dbase', '0.5');
  await win.selectOption('#dim-nRods', '8');
  await win.fill('#dim-etaTn', '0.72');
  const live = await win.textContent('#out-r');
  await win.click('#calc-btn');
  await win.waitForSelector('#protocol-wrapper:not(.hidden)');
  await win.screenshot({ path: path.join(OUT, 'electron-okno.png') });
  await win.click('#print-btn');
  for (let i = 0; i < 50 && !fs.existsSync(pdfPath); i++) await new Promise((r) => setTimeout(r, 200));
  const title = await win.title();
  console.log('titulek:', title, '| odkaz Projekt Manager v aplikaci:', pm, '| R:', live.trim());
  console.log('PDF:', fs.existsSync(pdfPath) ? fs.statSync(pdfPath).size + ' B' : 'NEULOŽENO', '| chyby:', errors.length ? errors : 'žádné');
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
