// E2E: záložky postupu (klik zpět / dopředu) a ÚS bez otázky na dotykové napětí.
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const URL = 'file://' + path.join(__dirname, '..', 'index.html');

let fail = 0;
const ok = (name, cond, info = '') => { console.log(`${cond ? 'OK  ' : 'FAIL'} ${name}${info ? ' — ' + info : ''}`); if (!cond) fail++; };
const visible = (page, id) => page.evaluate((i) => !document.getElementById(i).classList.contains('hidden'), id);

async function walk(page, ts, { stopAtModel = true } = {}) {
  await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.click('#start-btn');
  await page.fill('#measure-date', '2026-01-15');
  await page.click('#scr-mereni [data-next]');
  await page.fill('#rho-measured', '236.8');
  await page.click('#scr-rho [data-next]');
  await page.click(`.ts-card[data-ts="${ts}"]`);
  await page.click('#scr-stavba [data-next]');
  await page.locator('#image-picker .picker-card').nth(0).click();
  await page.click('#scr-zemnic [data-next]');
}

(async () => {
  const browser = await chromium.launch();
  for (const vp of [{ width: 1280, height: 900 }, { width: 412, height: 860 }]) {
    const tag = vp.width < 600 ? 'telefon' : 'počítač';
    const page = await (await browser.newContext({ viewport: vp })).newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));

    // ── DTS: Posouzení se zobrazí, záložky fungují
    await walk(page, 'dts_1sloup');
    ok(`${tag}: DTS – po zemniči přijde Posouzení`, await visible(page, 'scr-posouzeni'));
    ok(`${tag}: DTS – i budoucí krok (Model) je klikací`, await page.evaluate(() => document.querySelector('#quest li[data-q="model"]').classList.contains('clickable')));
    await page.click('#quest li[data-q="model"]');
    ok(`${tag}: DTS – klik na ještě nenavštívený Model → Model (vše vyplněno)`, await visible(page, 'scr-model'));
    await page.click('#quest li[data-q="rho"]');
    ok(`${tag}: klik na Rezistivitu → zpět na Rezistivitu`, await visible(page, 'scr-rho'));
    ok(`${tag}: zadaná rezistivita zůstala`, (await page.inputValue('#rho-measured')) === '236.8');
    await page.click('#quest li[data-q="mereni"]');
    ok(`${tag}: klik na Měření → Měření`, await visible(page, 'scr-mereni'));
    await page.click('#quest li[data-q="zemnic"]');
    ok(`${tag}: klik dopředu na už navštívený Zemnič`, await visible(page, 'scr-zemnic'));
    // dopředu přes nevyplněný krok → zastaví se tam s chybou
    await page.click('#quest li[data-q="rho"]');
    await page.fill('#rho-measured', '');
    await page.click('#quest li[data-q="posouzeni"]');
    ok(`${tag}: dopředu s prázdnou rezistivitou → zůstane na Rezistivitě s chybou`,
      (await visible(page, 'scr-rho')) && (await page.locator('#msgs-rho .msg.err').count()) === 1);
    await page.fill('#rho-measured', '236.8');
    await page.click('#quest li[data-q="posouzeni"]');
    await page.click('#next-btn');
    await page.waitForSelector('#scr-model:not(.hidden)');
    if (await page.locator('#dim-pole').count()) await page.selectOption('#dim-pole', '12/10'); else await page.fill('#dim-Dbase', '0.5');
    await page.click('#calc-btn');
    await page.waitForSelector('#protocol-wrapper:not(.hidden)');
    await page.click('#quest li[data-q="stavba"]');
    ok(`${tag}: z Protokolu klik na Stavbu → Stavba`, (await visible(page, 'scr-stavba')) && !(await visible(page, 'protocol-wrapper')));
    await page.click('#quest li[data-q="protokol"]');
    await page.waitForSelector('#protocol-wrapper:not(.hidden)');
    ok(`${tag}: klik na Protokol → protokol znovu vygenerován`, await page.locator('#proto-pages .a4').count() > 0);
    await page.click('#quest li[data-q="model"]');
    ok(`${tag}: z Protokolu klik na Model → Model`, await visible(page, 'scr-model'));
    // klávesnice
    await page.focus('#quest li[data-q="rho"]'); await page.keyboard.press('Enter');
    ok(`${tag}: záložka jde ovládat i Enterem`, await visible(page, 'scr-rho'));

    // ── nové spuštění: hned z Měření klik na Stavbu
    await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload();
    await page.click('#start-btn');
    await page.click('#quest li[data-q="stavba"]');
    ok(`${tag}: nově z Měření klik na Stavbu bez rezistivity → Rezistivita s chybou`,
      (await visible(page, 'scr-rho')) && (await page.locator('#msgs-rho .msg.err').count()) === 1);
    await page.fill('#rho-measured', '236.8');
    await page.click('#quest li[data-q="stavba"]');
    ok(`${tag}: po vyplnění klik na Stavbu → Stavba`, await visible(page, 'scr-stavba'));
    // po znovuotevření aplikace (uložené údaje) jde rovnou přeskočit na Zemnič
    await page.locator('.ts-card[data-ts="dts_1sloup"]').click();
    await page.click('#scr-stavba [data-next]');
    await page.locator('#image-picker .picker-card').nth(0).click();
    await page.reload();
    await page.click('#start-btn');
    await page.click('#quest li[data-q="zemnic"]');
    ok(`${tag}: po znovuotevření klik na Zemnič → Zemnič`, await visible(page, 'scr-zemnic'));

    // ── ÚS: Posouzení se přeskočí, 150 V
    await walk(page, 'us_1sloup');
    ok(`${tag}: ÚS – po zemniči rovnou Model (bez otázky na napětí)`, (await visible(page, 'scr-model')) && !(await visible(page, 'scr-posouzeni')));
    ok(`${tag}: ÚS – záložka Posouzení označená jako přeskočená`, await page.evaluate(() => document.querySelector('#quest li[data-q="posouzeni"]').classList.contains('skipped')));
    await page.click('#quest li[data-q="posouzeni"]', { force: true });
    ok(`${tag}: ÚS – klik na Posouzení nic neudělá`, await visible(page, 'scr-model'));
    await page.click('#prev-btn');
    ok(`${tag}: ÚS – Zpět z Modelu vede na Zemnič`, await visible(page, 'scr-zemnic'));
    await page.click('#scr-zemnic [data-back]');
    ok(`${tag}: ÚS – Zpět ze Zemniče na Stavbu`, await visible(page, 'scr-stavba'));
    await page.click('#quest li[data-q="model"]');
    await page.fill('#dim-Dbase', '0.5');
    await page.click('#calc-btn');
    await page.waitForSelector('#protocol-wrapper:not(.hidden)');
    const checks = await page.$$eval('.check-list li', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ')));
    ok(`${tag}: ÚS – jen podmínka R_E,max se 150 V`, checks.length === 1 && /U\s*vTp\s*=\s*150 V/.test(checks[0]), checks.map((t) => t.slice(0, 90)).join(' | '));
    ok(`${tag}: ÚS – R_E,max = 5·150/30 = 25 Ω`, checks.some((t) => t.includes('=25,00')));
    // přepnutí ÚS → DTS: Posouzení se zase nabízí
    await page.click('#quest li[data-q="stavba"]');
    await page.click('.ts-card[data-ts="dts_1sloup"]');
    ok(`${tag}: po změně na DTS už Posouzení není přeskočené`, !(await page.evaluate(() => document.querySelector('#quest li[data-q="posouzeni"]').classList.contains('skipped'))));
    await page.click('#scr-stavba [data-next]');
    await page.locator('#image-picker .picker-card').nth(0).click();
    await page.click('#scr-zemnic [data-next]');
    ok(`${tag}: DTS – Posouzení se zase zobrazí`, await visible(page, 'scr-posouzeni'));
    ok(`${tag}: žádné chyby JavaScriptu`, errors.length === 0, errors.join(' | '));
    await page.context().close();
  }
  await browser.close();
  console.log(fail ? `\n${fail} CHYB` : '\nvše OK');
  if (fail) process.exit(1);
})();
