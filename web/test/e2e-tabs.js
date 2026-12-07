// E2E: záložky postupu (klik zpět / dopředu) a ÚS s volbou prostředí A / B / C.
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

    // ── ÚS: Posouzení s volbou prostředí A / B / C
    await walk(page, 'us_1sloup');
    const txt = (sel) => page.evaluate((q) => document.querySelector(q).textContent, sel);
    ok(`${tag}: ÚS – po zemniči Posouzení s volbou prostředí`, (await visible(page, 'scr-posouzeni')) && (await visible(page, 'pos-us')) && !(await visible(page, 'pos-dts')));
    ok(`${tag}: ÚS – nadpis o prostředí`, /prostředí/.test(await txt('#h-posouzeni')));
    ok(`${tag}: ÚS – výchozí B, limit 25 Ω (2 kruhy)`, (await page.isChecked('input[name="us-env"][value="B"]')) && /25,00 Ω \(2 kruhy\)/.test(await txt('[data-env-limit="B"]')));
    ok(`${tag}: ÚS – vysvětlivka odlehlého místa je skrytá`, !(await visible(page, 'remote-box')));
    await page.click('label.choice:has(input[name="us-env"][value="C"])');
    ok(`${tag}: ÚS – klik na Odlehlé → vysvětlivka s body a)–f)`, (await visible(page, 'remote-box')) && (await page.locator('#remote-def tr').count()) === 6);
    ok(`${tag}: ÚS – odlehlé: U_vTp z naměřené ρ = 142,8 V`, /142,8 V/.test(await txt('#env-c-uvtp')), await txt('#env-c-uvtp'));
    await page.fill('#rho-s', '455');
    ok(`${tag}: ÚS – odlehlé s ρS = 455 → 159,1 V (příklad normy)`, /159,1 V/.test(await txt('#env-c-uvtp')) && /26,52 Ω/.test(await txt('[data-env-limit="C"]')));
    await page.click('label.choice:has(input[name="us-env"][value="A"])');
    ok(`${tag}: ÚS – A: vysvětlivka zmizí, limit 12,5 Ω`, !(await visible(page, 'remote-box')) && /12,50 Ω/.test(await txt('[data-env-limit="A"]')));
    await page.click('#next-btn');
    await page.waitForSelector('#scr-model:not(.hidden)');
    ok(`${tag}: ÚS jednosloupový – výběr typu sloupu a výrobce, žádný průměr paty`,
      (await page.locator('#dim-pole').count()) === 1 && (await page.locator('#dim-poleMaker').count()) === 1 && (await page.locator('#dim-Dbase').count()) === 0);
    await page.click('#calc-btn'); await page.waitForTimeout(200);
    ok(`${tag}: ÚS jednosloupový – bez sloupu protokol nejde`, !(await visible(page, 'protocol-wrapper')) && /Vyber sloup/.test(await txt('#live-msgs')));
    await page.selectOption('#dim-pole', '12/10');
    await page.click('#calc-btn');
    await page.waitForSelector('#protocol-wrapper:not(.hidden)');
    ok(`${tag}: ÚS jednosloupový – sloup v protokolu`, /Sloup: 12\/10/.test(await txt('#proto-pages')));
    const checks = await page.$$eval('.check-list li', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ')));
    ok(`${tag}: ÚS – protokol: R_E,max = 5·75/30 = 12,5 Ω a U_vT`, checks.some((t) => t.includes('=12,50')) && checks.some((t) => /106,6 V/.test(t)), checks.map((t) => t.slice(0, 80)).join(' | '));
    ok(`${tag}: ÚS – doporučení 3 kruhů`, checks.some((t) => /3 ekvipotenciální kruhy/.test(t)));
    ok(`${tag}: ÚS – v hlavičce prostředí A`, /Prostředí: A – bosí lidé/.test(await txt('#proto-pages')));
    // vlastní zemní proud I_RES (jen ÚS)
    await page.click('#quest li[data-q="posouzeni"]');
    ok(`${tag}: ÚS – I_RES výchozí 30 A, pole skryté`, /30/.test(await txt('#ie-us-show')) && !(await visible(page, 'ie-box')));
    await page.check('#ie-custom');
    await page.fill('#ie-us', '20');
    await page.click('#next-btn');
    ok(`${tag}: ÚS – I_RES 20 A nepustí dál`, (await visible(page, 'scr-posouzeni')) && /alespoň 30 A/.test(await txt('#msgs-posouzeni')));
    await page.fill('#ie-us', '50');
    ok(`${tag}: ÚS – I_RES 50 A → limit A 7,50 Ω`, /7,50 Ω/.test(await txt('[data-env-limit="A"]')));
    await page.click('#next-btn');
    await page.waitForSelector('#scr-model:not(.hidden)');
    await page.click('#calc-btn');
    await page.waitForSelector('#protocol-wrapper:not(.hidden)');
    const ch50 = await page.$$eval('.check-list li', (ls) => ls.map((l) => l.textContent.replace(/\s+/g, ' ')));
    ok(`${tag}: ÚS – protokol s I_RES = 50 A (R_E,max 7,5 Ω, U_vT 177,6 V)`, ch50.some((t) => t.includes('=7,50')) && ch50.some((t) => /177,6 V/.test(t)) && ch50.some((t) => /zadaný skutečný proud/.test(t)), ch50.map((t) => t.slice(0, 80)).join(' | '));
    await page.click('#quest li[data-q="posouzeni"]');
    await page.uncheck('#ie-custom');
    // 3 kruhy → vyšší limit
    await page.click('#quest li[data-q="zemnic"]');
    await page.locator('#image-picker .picker-card', { hasText: 'Trojit' }).click();
    await page.click('#quest li[data-q="posouzeni"]');
    ok(`${tag}: ÚS – 3 kruhy: limit A 18,75 Ω`, /18,75 Ω \(3 kruhy\)/.test(await txt('[data-env-limit="A"]')));
    // přepnutí ÚS → DTS: původní 75 / 150 V
    await page.click('#quest li[data-q="stavba"]');
    await page.click('.ts-card[data-ts="dts_1sloup"]');
    await page.click('#scr-stavba [data-next]');
    await page.locator('#image-picker .picker-card').nth(0).click();
    await page.click('#scr-zemnic [data-next]');
    ok(`${tag}: DTS – Posouzení 75 / 150 V beze změny`, (await visible(page, 'pos-dts')) && !(await visible(page, 'pos-us')) && /Jaké dotykové napětí platí/.test(await txt('#h-posouzeni')));
    ok(`${tag}: žádné chyby JavaScriptu`, errors.length === 0, errors.join(' | '));
    await page.context().close();
  }
  await browser.close();
  console.log(fail ? `\n${fail} CHYB` : '\nvše OK');
  if (fail) process.exit(1);
})();
