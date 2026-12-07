// E2E test v prohlížeči (Playwright/Chromium), BEZ přístupu k internetu.
// Spuštění: node test/e2e-browser.js [výstupní složka pro screenshoty/PDF]
'use strict';
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const C = require('../calc-core.js');

const OUT = process.argv[2] || path.join(__dirname, '..', 'e2e-out');
fs.mkdirSync(OUT, { recursive: true });
const URL = 'file://' + path.join(__dirname, '..', 'index.html');

const CASES = [
  { name: 'sloup-KK', ts: 'dts_1sloup', idx: 0, dims: { pole: '12/10' }, expect: 17.64, checkNoPole: true },
  { name: 'sloup-KKP', ts: 'dts_1sloup', idx: 1, dims: { pole: '10,5/25', poleMaker: '1', Lp: 12.5 }, expect: 12.98 },
  { name: 'sloup-KKT', ts: 'dts_stozar', idx: 2, dims: { Dbase: 0.5, nRods: '8', etaTn: 0.72 }, expect: 15.16 },
  { name: 'sloup-KKK', ts: 'dts_1sloup', idx: 3, dims: { pole: '12/10' }, expect: 11.04 },
  { name: 'kiosk-KK', ts: 'dts_kiosk', idx: 0, dims: { a0: 3.5, b0: 3 }, expect: 13.58 },
  { name: 'kiosk-KKP2', ts: 'dts_kiosk', idx: 1, dims: { a0: 3.5, b0: 3, Lp: 12.5, nStrips: '2' }, expect: 9.23 },
  { name: 'kiosk-KKT10', ts: 'dts_kiosk', idx: 2, dims: { a0: 3.5, b0: 3, nRods: '10', etaTn: 0.70 }, expect: 12.00 },
  { name: 'kiosk-KKT10-grafP1', ts: 'dts_kiosk', idx: 2, dims: { a0: 3.5, b0: 3, nRods: '10' } },
  { name: 'US-KK-150V', ts: 'us_1sloup', idx: 0, dims: { pole: '12/10' }, us: true, expect: 17.64, limitExpected: '=25,00' },
  { name: 'sloup-KK-atyp-vysek', ts: 'dts_1sloup', idx: 0, dims: { pole: '9/10' }, atyp: true, expectAbove: 17.64 },
  { name: 'stozar-rho40-prisnejsi', ts: 'dts_stozar', idx: 0, dims: { Dbase: 0.5 }, rho: 40, strictExpected: true }
];

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const blocked = [], errors = [];
  await ctx.route('**/*', (route) => {
    const u = route.request().url();
    if (u.startsWith('file:') || u.startsWith('data:')) return route.continue();
    blocked.push(u); return route.abort();
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  // Logo sb-projekt-logo.png je volitelné (img se při chybě sám odstraní) – jeho absence není chyba.
  const optional = (u) => /sb-projekt-logo\.png$/.test(u || '');
  page.on('console', (m) => {
    if (m.type() === 'error' && !(/ERR_FILE_NOT_FOUND/.test(m.text()) && optional(m.location().url))) errors.push(m.text());
  });
  page.on('requestfailed', (r) => { if (r.url().startsWith('file:') && !optional(r.url())) errors.push('404: ' + r.url()); });

  let fail = 0;
  for (const c of CASES) {
    await page.goto(URL);
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    // úvodní obrazovka → otázky krok za krokem
    await page.click('#start-btn');
    // leden + sucho → K = 1,00, takže ρ_vyp = zadaná hodnota (akceptační hodnoty norem jsou bez K)
    await page.fill('#measure-date', '2026-01-15');
    await page.click('#scr-mereni [data-next]');
    await page.fill('#rho-measured', String(c.rho || 236.8));
    await page.click('#scr-rho [data-next]');
    await page.click(`.ts-card[data-ts="${c.ts}"]`);
    await page.click('#scr-stavba [data-next]');
    await page.locator('#image-picker .picker-card').nth(c.idx).click();
    await page.click('#scr-zemnic [data-next]');
    // DTS: 75 / 150 V; ÚS: prostředí A / B / C (výchozí B)
    if (c.us) {
      const vis = await page.evaluate(() => !document.getElementById('pos-us').classList.contains('hidden') && document.getElementById('pos-dts').classList.contains('hidden'));
      if (!vis) { console.log('DETAIL ÚS – nezobrazila se volba prostředí'); fail++; }
    } else if (!(await page.evaluate(() => document.getElementById('pos-us').classList.contains('hidden')))) { console.log('DETAIL DTS – zobrazila se volba ÚS'); fail++; }
    await page.click('#next-btn');
    await page.waitForSelector('#scr-model:not(.hidden)');
    if (c.ts.endsWith('_1sloup')) {
      const hs0 = await page.evaluate(() => document.getElementById('model-canvas')._editor.handles());
      if (await page.locator('#dim-Dbase').count() || hs0.some((h) => h.id === 'Dbase')) { console.log('DETAIL pata není zamknutá'); fail++; }
    }
    if (c.checkNoPole) {
      await page.click('#calc-btn'); await page.waitForTimeout(200);
      const blocked = await page.evaluate(() => document.getElementById('protocol-wrapper').classList.contains('hidden') && /Vyber sloup/.test(document.getElementById('live-msgs').textContent));
      if (!blocked) { console.log('DETAIL protokol šel vygenerovat bez sloupu'); fail++; }
    }
    for (const [k, v] of Object.entries(c.dims)) {
      const el = page.locator('#dim-' + k);
      if (await el.evaluate((e) => e.tagName) === 'SELECT') await el.selectOption(String(v));
      else await el.fill(String(v));
    }
    if (c.atyp) {
      // odemknout tvar a vnější obvod „vysekat“: vrchol na ose +y posunout ke středu
      await page.click('#unlock-btn');
      await page.waitForTimeout(150);
      const box = await page.locator('#model-canvas').boundingBox();
      const hs = await page.evaluate(() => document.getElementById('model-canvas')._editor.handles());
      const v = hs.filter((h) => h.id.startsWith('v:1:')).sort((a, b) => a.y - b.y)[0];
      const base = await page.evaluate(() => document.getElementById('model-canvas')._editor.origin());
      await page.mouse.move(box.x + v.x, box.y + v.y); await page.mouse.down();
      await page.mouse.move(box.x + v.x + (base.x - v.x) * 0.4, box.y + v.y + (base.y - v.y) * 0.4, { steps: 6 }); await page.mouse.up();
      await page.waitForTimeout(200);
    }
    const live = await page.textContent('#out-r');
    const R = parseFloat(live.replace(',', '.'));
    let ok = true;
    if (c.expect !== undefined && !(Math.abs(R - c.expect) <= 0.02)) ok = false;
    await page.screenshot({ path: path.join(OUT, c.name + '-form.png'), fullPage: true });
    await page.click('#calc-btn');
    await page.waitForSelector('#protocol-wrapper:not(.hidden)');
    const info = await page.evaluate(() => ({
      katex: document.querySelectorAll('#protocol-wrapper .katex').length,
      katexErr: document.querySelectorAll('#protocol-wrapper .katex-error').length,
      svg: !!document.querySelector('#proto-pages .schema-card svg'),
      pages: document.querySelectorAll('#proto-pages .a4').length,
      overflow: [...document.querySelectorAll('#proto-pages .a4-left, #proto-pages .a4-right')].filter((c) => c.scrollHeight > c.clientHeight + 1).length,
      rods: document.querySelectorAll('#proto-pages .schema-card .rod').length - (document.querySelector('#proto-pages .schema-card .rod') && document.querySelectorAll('#proto-pages .schema-card .rod').length ? 1 : 0),
      final: document.querySelector('.final-result-box').textContent.trim(),
      checks: [...document.querySelectorAll('.check-list li')].map((l) => l.textContent.replace(/\s+/g, ' ').trim().slice(0, 140)),
      fontInter: document.fonts.check('600 12px Inter'),
      katexFont: document.fonts.check('12px KaTeX_Main')
    }));
    if (c.expectAbove && !(R > c.expectAbove)) ok = false; // výsek → menší plocha → vyšší odpor
    if (c.atyp && !(await page.evaluate(() => /atypický tvar/.test(document.getElementById('proto-pages').textContent)))) ok = false;
    if (c.ts.endsWith('_1sloup') && !(await page.evaluate((t) => document.getElementById('proto-pages').textContent.includes('Sloup: ' + t), c.dims.pole))) ok = false;
    if (c.limitExpected && !info.checks.some((t) => t.includes(c.limitExpected))) ok = false; // ÚS: R_E,max = 5·150/30 = 25 Ω
    if (c.strictExpected && !info.checks.some((t) => /1,5⋅UvTp/.test(t) && /3,75/.test(t))) ok = false;
    if (info.overflow || info.pages < 1) ok = false; // nic nesmí přetékat přes stránku
    if (info.katex < 3 || info.katexErr || !info.svg || !info.fontInter || !info.katexFont) ok = false;
    await page.screenshot({ path: path.join(OUT, c.name + '-protocol.png'), fullPage: true });
    await page.emulateMedia({ media: 'print' });
    await page.pdf({ path: path.join(OUT, c.name + '.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
    await page.emulateMedia({ media: 'screen' });
    if (!ok) console.log("DETAIL", JSON.stringify({ R, overflow: info.overflow, pages: info.pages, katex: info.katex, svg: info.svg }));
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${c.name.padEnd(20)} live: ${live.trim().padEnd(26)} str:${info.pages} katex:${info.katex} rods:${info.rods} | ${info.final}`);
    info.checks.forEach((t) => console.log('       ' + t));
    if (!ok) fail++;
  }
  console.log('blokované síťové požadavky:', blocked.length ? blocked : 'žádné');
  console.log('chyby v konzoli:', errors.length ? errors : 'žádné');
  await browser.close();
  if (fail || blocked.length || errors.length) process.exit(1);
})();
