// Úplnost protokolu: všech 19 kombinací stavba × zemnič – každá musí obsahovat všechny výpočty a posouzení.
// Spuštění: node test/e2e-matrix.js
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const URL = 'file://' + path.join(__dirname, '..', 'index.html');
const BUILD = { dts_1sloup: 'pole', dts_stozar: 'pole', us_1sloup: 'pole', us_stozar: 'pole', dts_kiosk: 'kiosk' };
const SYS = { pole: ['KK', 'KKP', 'KKT', 'KKK'], kiosk: ['KK', 'KKP', 'KKT'] };
const NEED = {
  base: ['1. Výpočtová rezistivita půdy', 'dle vztahu (3-4)', 'dle vztahu (3-12)', 'uzemnění', '3. Posouzení',
    'Schéma uzemnění', 'Délka výkopů', 'Obnova vegetační plochy', 'Výkop (1)', 'Výkop (2)', 'D₁ ='],
  kiosk: ['dle vztahu (3-7)'],
  KKK: ['dle vztahu (3-13)', 'Výkop (3)', 'D₃ ='],
  KKP: ['dle vztahu (3-3)', 'dle vztahu (3-14)', 'Výkop (P)'],
  KKT: ['dle vztahu (3-5)', 'dle vztahu (3-11)', 'dle vztahu (3-10)', 'dle vztahu (3-15)', 'tyč SR02'],
  dts: ['PNE 33 3301-1 ed.2 čl. 5.1', 'R_{tMAX}'],
  us: ['čl. 3.4.3.1.2 c)', 'R_{E,max}', 'UvTp = 150 V (úsekový spínač – venkovní vedení vn v obcích, PNE 33 0000-1 ed.7 tab. č. 4 bod 2 b); ČEZd TST 0017r00 čl. 3.2.6.2.3)']
};
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1300, height: 900 } });
  const errs = []; p.on('pageerror', (e) => errs.push(String(e)));
  let fail = 0, n = 0;
  for (const [ts, shape] of Object.entries(BUILD)) {
    for (const [idx, sys] of SYS[shape].entries()) {
      await p.goto(URL); await p.evaluate(() => localStorage.clear()); await p.reload();
      await p.click('#start-btn'); await p.fill('#measure-date', '2026-06-15'); await p.click('#scr-mereni [data-next]');
      await p.fill('#rho-measured', '120'); await p.click('#scr-rho [data-next]');
      await p.click(`.ts-card[data-ts="${ts}"]`); await p.click('#scr-stavba [data-next]');
      await p.locator('#image-picker .picker-card').nth(idx).click(); await p.click('#scr-zemnic [data-next]');
      if (!ts.startsWith('us_')) await p.click('#next-btn'); // ÚS: Posouzení se přeskakuje (25 V)
      await p.waitForSelector('#scr-model:not(.hidden)');
      if (ts === 'dts_1sloup') await p.selectOption('#dim-pole', '12/10');
      await p.click('#calc-btn'); await p.waitForSelector('#proto-pages .a4');
      await p.waitForTimeout(150);
      const info = await p.evaluate(() => ({
        text: document.getElementById('proto-pages').textContent,
        tex: [...document.querySelectorAll('#proto-pages annotation')].map((a) => a.textContent).join(' '),
        over: [...document.querySelectorAll('#proto-pages .a4-left, #proto-pages .a4-right')].filter((c) => c.scrollHeight > c.clientHeight + 1).length,
        pages: document.querySelectorAll('#proto-pages .a4').length,
        katexErr: document.querySelectorAll('#proto-pages .katex-error').length
      }));
      const all = info.text + ' ' + info.tex;
      const need = NEED.base.concat(shape === 'kiosk' ? NEED.kiosk : [], NEED[sys] || [], ts.startsWith('us_') ? NEED.us.concat([sys === 'KKK' ? 'k = 7,5 (tři' : 'k = 5,0 (dva']) : NEED.dts);
      if (ts === 'dts_1sloup') need.push('Sloup: 12/10', 'sloup 12/10 · d₂ 0,363 m');
      // ÚS: R_tMAX se nepočítá
      if (ts.startsWith('us_') && all.includes('R_{tMAX}')) need.push('BEZ R_tMAX U ÚS');
      const missing = need.filter((s) => !all.includes(s));
      if (info.over) missing.push('PŘETEČENÍ STRÁNKY');
      if (info.katexErr) missing.push('CHYBA VZORCE');
      n++;
      if (missing.length) fail++;
      console.log(`${missing.length ? 'FAIL' : 'OK  '} ${ts.padEnd(11)} ${sys.padEnd(4)} str:${info.pages}${missing.length ? '  chybí: ' + missing.join(' | ') : ''}`);
    }
  }
  console.log(`\n${n - fail}/${n} kombinací kompletních; chyby JS: ${errs.length ? errs.join('; ') : 'žádné'}`);
  await b.close();
  process.exit(fail || errs.length ? 1 : 0);
})();
