// Akceptační testy – zadání v2, kap. 7. Spuštění: node --test test/
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../calc-core.js');

const TOL = 0.02;
function near(actual, expected, label, tol = TOL) {
  assert.ok(Math.abs(actual - expected) <= tol,
    `${label}: očekáváno ${expected} ± ${tol}, vypočteno ${actual.toFixed(4)}`);
}
function step(res, key) {
  const s = res.steps.find((x) => x.key === key);
  assert.ok(s, `chybí krok ${key}`);
  return s.value;
}
const RHO = 236.8;
const pole = (system, extra = {}) =>
  C.computeEarthing({ rho: RHO, building: 'dts_1sloup', system, Dbase: 0.5, ...extra });
const kiosk = (system, extra = {}, rho = RHO) =>
  C.computeEarthing({ rho, building: 'dts_kiosk', system, a1: 5.5, b1: 5, a2: 7.5, b2: 7, ...extra });

test('Dbase 0,5 → D1 2,5; D2 6,5; D3 10,5', () => {
  const g = C.poleGeometry(0.5);
  near(g.D1, 2.5, 'D1', 1e-9); near(g.D2, 6.5, 'D2', 1e-9); near(g.D3, 10.5, 'D3', 1e-9);
});

test('Sloup – dvojitý kruh', () => {
  const r = pole('KK');
  near(step(r, 'R1'), 43.55, 'Rk1');
  near(step(r, 'R2'), 19.75, 'Rk2');
  near(r.R, 17.64, 'Rkk');
});

test('Sloup – trojitý kruh', () => {
  const r = pole('KKK');
  near(step(r, 'R3'), 13.07, 'Rk3');
  near(r.R, 11.04, 'Rkkk');
});

test('Sloup – 8 tyčí (η_tn 0,72, η_OT 0,66)', () => {
  const r = pole('KKT', { nRods: 8, etaTnOverride: 0.72 });
  near(step(r, 'Rt'), 133.15, 'Rt', 0.05); // norma zaokrouhluje mezivýsledky (ln 200 apod.)
  near(step(r, 'Rtn'), 23.12, 'Rt8');
  near(r.R, 15.16, 'Rkkt');
  near(r.steps.find((s) => s.key === 'ROT').eta, 0.66, 'η_OT', 1e-9);
});

test('Sloup – 1 pásek 12,5 m (η_OP 0,85)', () => {
  const r = pole('KKP', { nStrips: 1, Lp: 12.5 });
  near(step(r, 'Rp'), 29.44, 'Rp');
  near(r.R, 12.98, 'Rkkp');
});

test('Kiosk – dva nekruhové obvody, η_OO = 0,69', () => {
  const r = kiosk('KK');
  near(step(r, 'D1'), 5.92, 'D1'); near(step(r, 'D2'), 8.18, 'D2');
  near(step(r, 'R1'), 21.89, 'Ro1'); near(step(r, 'R2'), 16.37, 'Ro2');
  near(r.R, 13.58, 'Roo');
  assert.strictEqual(r.steps.find((s) => s.key === 'ROO').eta, 0.69,
    'η_OO pro nekruhové obvody musí být 0,69 (tab. 3.5), ne 0,77');
});

test('Kiosk – 2 pásky 12,5 m (tab. 7.2 → 9,23)', () => {
  const r = kiosk('KKP', { nStrips: 2, Lp: 12.5 });
  near(step(r, 'Rp'), 29.44, 'Rp1');
  near(step(r, 'Rpn'), 15.33, 'Rp2');
  near(r.R, 9.23, 'ROP');
});

test('Kiosk – 10 tyčí (η_tn 0,70, η_OT 0,66)', () => {
  const r = kiosk('KKT', { nRods: 10, etaTnOverride: 0.70 });
  near(step(r, 'Rtn'), 19.02, 'Rt10');
  near(r.R, 12.00, 'Root');
});

test('Další ρ z tabulek norem', () => {
  near(kiosk('KK', {}, 114.9).R, 6.58, 'Roo ρ=114,9');
  near(C.computeEarthing({ rho: 114.9, building: 'dts_1sloup', system: 'KKK', Dbase: 0.5 }).R, 5.35, 'Rkkk ρ=114,9');
  near(kiosk('KK', {}, 50).R, 2.87, 'Roo ρ=50');
  near(C.computeEarthing({ rho: 50, building: 'dts_1sloup', system: 'KK', Dbase: 0.5 }).R, 3.72, 'Rkk ρ=50');
  near(C.computeEarthing({ rho: 50, building: 'dts_1sloup', system: 'KKT', Dbase: 0.5, nRods: 8, etaTnOverride: 0.72 }).R, 3.20, 'Rkkt ρ=50');
});

test('η_tn z grafu P1 – kontrolní hodnoty příkladů normy', () => {
  near(C.etaTn(8, 1.66).value, 0.72, 'n=8, a/L=1,66');
  near(C.etaTn(10, 1.69).value, 0.70, 'n=10, a/L=1,69');
  near(C.etaTn(4, 3.05).value, 0.92, 'n=4, a/L=3,05');
  // a/L z geometrie: sloup D2 = 6,5 m, 8 tyčí; kiosk D2 = 8,18 m, 10 tyčí
  near(pole('KKT', { nRods: 8 }).steps.find((s) => s.key === 'a').aL, 1.66, 'a/L sloup 8 tyčí');
  near(kiosk('KKT', { nRods: 10 }).steps.find((s) => s.key === 'a').aL, 1.69, 'a/L kiosk 10 tyčí');
});

const A = (vals, sp = [1, 3, 5]) => C.resistivityA(vals.map((v, i) => ({ spacing: sp[i], value: v })));

test('Rezistivita – tab. 3.1–3.3', () => {
  let r = A([500, 250, 150]);
  near(r.rhoVyp, 236.8, 'ρ', 0.05); near(r.delta15, -0.70, 'Δρ15'); assert.strictEqual(r.model, 'HoL');
  r = A([120, 110, 115]);
  near(r.rhoVyp, 114.9, 'ρ', 0.05); near(r.delta15, -0.04, 'Δρ15'); assert.strictEqual(r.model, 'homogenni');
  r = A([124, 279, 383]);
  near(r.rhoVyp, 210.4, 'ρ', 0.05); near(r.delta15, 2.09, 'Δρ15'); assert.strictEqual(r.model, 'LoH');
  r = A([50, 50, 50]);
  near(r.rhoVyp, 50.0, 'ρ', 0.05); assert.strictEqual(r.model, 'homogenni');
  r = A([300, 100, 500]);
  near(r.rhoVyp, 195.7, 'ρ', 0.05); near(r.delta15, 0.67, 'Δρ15'); assert.strictEqual(r.model, 'homogenni');
  assert.ok(r.inconclusive && r.warnings.some((w) => /opakovat/.test(w)), 'chybí varování o neprůkazném měření');
  r = A([500, 150, 110], [1, 5, 8]);
  near(r.rhoVyp, 168.9, 'ρ 1/5/8 m', 0.05);
  near(r.delta15, -0.70, 'Δρ15 1/5/8 m (tab. 3.2 – z ρ1m a ρ5m)'); assert.strictEqual(r.model, 'HoL');
});

test('Rezistivita – jedno měření s vyloučeným extrémem', () => {
  const r = C.resistivityB([{ value: 200 }, { value: 1000, excluded: true }, { value: 300 }]);
  near(r.rhoVyp, 250, 'ρ');
});

test('Sezónní koeficient se aplikuje jen na ρ1m', () => {
  const r = C.resistivityA([{ spacing: 1, value: 500 }, { spacing: 3, value: 250 }, { spacing: 5, value: 150 }],
    { applySeasonal: true, month: 7, condition: 'dest' });
  assert.strictEqual(r.K, 2.0);
  assert.deepStrictEqual(r.rows.map((x) => x.used), [1000, 250, 150]);
  near(r.rhoVyp, 3 / (1 / 1000 + 1 / 250 + 1 / 150), 'ρ_vyp s K', 1e-9);
});

test('Tabulka K: červen v deštivém období 1,9; model půdy z hodnot bez K', () => {
  assert.strictEqual(C.seasonalK(6, 'dest'), 1.9);
  assert.strictEqual(C.seasonalK(6, 'sucho'), 1.3);
  // 120/110/115 je homogenní; s K = 2,0 na ρ1m by vyšlo 240/110/115 → HoL. Model musí zůstat homogenní.
  const r = C.resistivityA([{ spacing: 1, value: 120 }, { spacing: 3, value: 110 }, { spacing: 5, value: 115 }],
    { applySeasonal: true, month: 7, condition: 'dest' });
  assert.strictEqual(r.model, 'homogenni');
});

test('Zaokrouhlené mezivýsledky = přesný výpočet ± 0,02 Ω', () => {
  for (const sys of ['KK', 'KKK', 'KKP', 'KKT']) {
    const e = { nStrips: 1, Lp: 12.5, nRods: 8 };
    const a = pole(sys, e).R, b = pole(sys, { ...e, exact: true }).R;
    near(a, b, 'sloup ' + sys);
  }
  // protokol: Rkk = Rk1·Rk2/(Rk1+Rk2)/η přesně z vytištěných čísel
  const r = pole('KK');
  near(r.R, C.r2(43.54 * 19.74 / (43.54 + 19.74) / 0.77), 'Rkk z vytištěných mezivýsledků', 1e-9);
});

test('Validace – nepovolené kombinace', () => {
  assert.throws(() => pole('KKT', { nRods: 6 }), /4 nebo 8–10/);
  assert.throws(() => kiosk('KKP', { nStrips: 3, Lp: 10 }), /1–2 pásky/);
  assert.throws(() => pole('KKP', { nStrips: 2, Lp: 10 }), /1 pásek/);
  assert.throws(() => C.assess({ R: 3, building: 'us_1sloup', system: 'KK', UvTp: 75, IE: 20 }), /30 A/);
});

test('R_tMAX = 2·U_vTp/I_RES – tab. 5.1 PNE 33 3301-1 ed.2', () => {
  const tab = [[75, 10, 15], [75, 20, 7.5], [75, 30, 5], [150, 10, 30], [150, 20, 15], [150, 30, 10]];
  for (const [U, I, R] of tab) {
    const c = C.assess({ R: 1, building: 'dts_kiosk', system: 'KK', UvTp: U, IE: I < 30 ? 30 : I }).checks[0];
    if (I >= 30) near(c.max, R, `U ${U} V, I ${I} A`, 1e-9);
  }
  // I_RES < 30 A se nepovoluje (TST 0017) – hodnoty 10 a 20 A jen přes vzorec:
  near(2 * 75 / 10, 15, 'vzorec (3)', 1e-9);
  // výchozí DTS: 75 V, 30 A → 5 Ω
  const d = C.assess({ R: 4.9, building: 'dts_1sloup', system: 'KK' });
  near(d.checks[0].max, 5, 'výchozí DTS 5 Ω', 1e-9); assert.ok(d.ok);
  // přísnější čl. 5.1.1: 1,5·75/30 = 3,75
  near(C.assess({ R: 1, building: 'dts_stozar', system: 'KK', strict: true }).checks[0].max, 3.75, 'čl. 5.1.1', 1e-9);
});

test('Posouzení ÚS – prostředí A/B/C, limit podle počtu kruhů, U_vT dle (18)', () => {
  const lim = (env, sys, extra) => C.assess(Object.assign({ R: 1, building: 'us_1sloup', system: sys, usEnv: env }, extra)).checks[0];
  // R_E,max = k · U_vTp / I_E (PNE 33 0000-1 čl. 3.4.3.1.2 c), k = 5 / 7,5
  near(lim('A', 'KK').max, 12.5, 'A, 2 kruhy', 1e-9); near(lim('A', 'KKK').max, 18.75, 'A, 3 kruhy', 1e-9);
  near(lim('B', 'KK').max, 25, 'B, 2 kruhy', 1e-9); near(lim('B', 'KKK').max, 37.5, 'B, 3 kruhy', 1e-9);
  // C – odlehlé: U_vTp = 75·(1 + (1000 + 1,5·455)/1500) = 159,1 V (příklad PNE 33 3301-1 str. 12)
  const c = lim('C', 'KK', { rhoS: 455 });
  near(c.UvTp, 159.1, 'U_vTp odlehlé', 1e-9); near(c.max, 26.52, 'C, 2 kruhy', 1e-9);
  assert.throws(() => lim('C', 'KK', {}), /ρ_S/);
  // výchozí prostředí B; DTS beze změny
  assert.strictEqual(C.assess({ R: 9.62, building: 'us_1sloup', system: 'KK' }).checks[0].UvTp, 150);
  near(C.assess({ R: 1, building: 'us_1sloup', system: 'KK', IE: 60 }).checks[0].max, 12.5, '5·150/60', 1e-9);
  const d = C.assess({ R: 1, building: 'dts_1sloup', system: 'KK', UvTp: 150 });
  assert.strictEqual(d.checks.length, 1); assert.strictEqual(d.checks[0].key, 'rtmax');
  // U_vT = k_kr · k_ρ1 · ρ1 · I_RES (PNE 33 3301-1 ed.2 vzorec (18), tab. 7.2)
  const u2 = C.assess({ R: 9.62, building: 'us_1sloup', system: 'KK', usEnv: 'B', rho1: 236.8 });
  const v = u2.checks.find((x) => x.key === 'uvt');
  near(v.UvT, 106.6, '0,015·236,8·30', 1e-9); assert.ok(v.ok && u2.ok); assert.strictEqual(v.rho1max, 333);
  const uA = C.assess({ R: 9.62, building: 'us_1sloup', system: 'KK', usEnv: 'A', rho1: 236.8 });
  assert.ok(!uA.ok && uA.hint3, 'A + 2 kruhy nevyhoví → doporučit 3 kruhy');
  const v3 = C.assess({ R: 9.62, building: 'us_1sloup', system: 'KKK', usEnv: 'A', rho1: 236.8 }).checks.find((x) => x.key === 'uvt');
  near(v3.UvT, 42.6, '0,006·236,8·30', 1e-9); assert.strictEqual(v3.rho1max, 417);
  // k_ρ1 (16): ρ1 = 300, ρ3 = 150 → 1,7 − 0,7·0,5 = 1,35
  assert.strictEqual(C.kRho1(300, 150), 1.35); assert.strictEqual(C.kRho1(150, 300), 1);
  // (19) s páskem: U_vT · R_t / R_t_kr
  const v19 = C.assess({ R: 8, Rkr: 10, building: 'us_1sloup', system: 'KKP', usEnv: 'B', rho1: 200 }).checks.find((x) => x.key === 'uvt');
  const base = { date: '2026-01-15', condition: 'sucho', applySeasonal: true, rhoMode: 'M', rhoMeasured: 236.8, Dbase: 0.5, usEnv: 'B' };
  const wP = C.computeAll(Object.assign({ building: 'us_1sloup', system: 'KKP', Lp: 12.5, nStrips: 1 }, base)).warnings;
  assert.ok(wP.some((w) => /TST 0017 kap\. 3\.2\.6\.2/.test(w) && /nedoporučuje/.test(w)), 'ÚS + pásek → upozornění TST');
  assert.ok(!C.computeAll(Object.assign({ building: 'dts_1sloup', system: 'KKP', Lp: 12.5, nStrips: 1 }, base)).warnings.some((w) => /Úsekový spínač/.test(w)), 'DTS beze změny');
  assert.strictEqual(v19.eq, '19'); near(v19.UvT, 72, '0,015·200·30·0,8', 1e-9);
});

test('Výkopy – sloup 3 kruhy a kiosk s 2 pásky', () => {
  const g = pole('KKK').geometry;
  const t = C.trenches(g, 'KKK');
  // π·(2,5+6,5+10,5) + 2·1 (přívod vlevo/vpravo) + 4·(2 + 2) = 61,26 + 18 = 79,26 m
  near(t.total.L, Math.PI * 19.5 + 18, 'délka výkopů sloup', 1e-9);
  assert.match(t.segments[3].label, /2× vlevo a vpravo/);
  const s1 = t.segments[0]; // 1. kruh, z = 0,6 → mimo výkop 0,6+0,35+0,60 = 1,55 m
  near(s1.wOutside, 1.55, 'šířka mimo výkop', 1e-9);
  near(s1.area, s1.L * (0.35 + 1.55), 'plocha vegetace', 1e-9);
  const k = C.trenches(kiosk('KKP', { nStrips: 2, Lp: 12.5 }).geometry, 'KKP');
  near(k.total.L, 21 + 29 + 4 + 4 + 25, 'délka výkopů kiosk', 1e-9);
});

test('computeAll – celý průchod (kiosk, 1/3/5 m, bez K)', () => {
  const r = C.computeAll({ date: '2026-07-15', condition: 'sucho', applySeasonal: false, rhoMode: 'A',
    measA: [{ spacing: 1, value: 500 }, { spacing: 3, value: 250 }, { spacing: 5, value: 150 }],
    building: 'dts_kiosk', system: 'KK', a1: 5.5, b1: 5, a2: 7.5, b2: 7 });
  near(r.earthing.R, 13.58, 'Roo');
  near(r.assessment.checks[0].max, 5, 'R_tMAX výchozí');
  assert.strictEqual(r.assessment.ok, false);
  assert.ok(r.warnings.some((w) => /200 Ωm/.test(w)));
});

test('Jedna naměřená hodnota: ρ_vyp = ρ · K', () => {
  const r = C.resistivityMeasured(200, { applySeasonal: true, month: 7, condition: 'sucho' });
  near(r.rhoVyp, 280, 'ρ · K (červenec, sucho 1,4)', 1e-9);
  near(C.resistivityMeasured(236.8).rhoVyp, 236.8, 'bez K', 1e-9);
  const all = C.computeAll({ date: '2026-07-15', condition: 'sucho', applySeasonal: false, rhoMode: 'M', rhoMeasured: 236.8,
    building: 'dts_1sloup', system: 'KK', Dbase: 0.5 });
  near(all.earthing.R, 17.64, 'Rkk z jedné hodnoty');
  assert.throws(() => C.resistivityMeasured(0), /naměřenou/);
});

test('Přísnější podmínka 1,5·U_vTp se zapíná sama (stožár + ρ < 50 Ωm)', () => {
  const run = (building, rho) => C.computeAll({ applySeasonal: false, rhoMode: 'M', rhoMeasured: rho,
    building, system: 'KK', Dbase: 0.5 }).assessment.checks[0];
  near(run('dts_stozar', 40).max, 3.75, 'stožár, ρ 40 → 1,5·75/30', 1e-9);
  near(run('dts_stozar', 50).max, 5, 'stožár, ρ 50 → běžná 2·75/30', 1e-9);
  near(run('dts_1sloup', 40).max, 5, 'jednosloup, ρ 40 → běžná', 1e-9);
  // ÚS: R_tMAX se nepočítá, rozhoduje R_E,max = k·150/30 (přísnější 1,5·U_vTp se ÚS netýká)
  near(run('us_stozar', 30).max, 25, 'ÚS stožár → R_E,max 25 Ω', 1e-9);
});

test('Atypický tvar: náhradní průměr z plochy (3-7), η_OO 0,69', () => {
  const rect = (a, b) => [[-a / 2, -b / 2], [a / 2, -b / 2], [a / 2, b / 2], [-a / 2, b / 2]];
  // kiosk s obvody zadanými jako polygony = totéž jako a×b → Roo 13,58 (tab. 7.1)
  const k = C.computeEarthing({ rho: 236.8, building: 'dts_kiosk', system: 'KK', a0: 3.5, b0: 3, a1: 5.5, b1: 5, a2: 7.5, b2: 7,
    custom: { rings: [rect(5.5, 5), rect(7.5, 7)] } });
  near(k.R, 13.58, 'Roo z polygonů');
  // sloup: výsek (L-tvar) – plocha 6,5² − 2·2 = 38,25 m² → D = √(4·38,25/π) = 6,98 m
  const L = [[-3.25, -3.25], [3.25, -3.25], [3.25, 1.25], [1.25, 1.25], [1.25, 3.25], [-3.25, 3.25]];
  const r = C.computeEarthing({ rho: 236.8, building: 'dts_1sloup', system: 'KK', Dbase: 0.5,
    custom: { rings: [rect(2.5, 2.5), L] } });
  const d2 = r.steps.find((s) => s.key === 'D2');
  near(d2.S, 38.25, 'plocha L-tvaru', 1e-9); near(d2.value, 6.98, 'D_ekv');
  assert.strictEqual(r.steps.find((s) => s.key === 'ROO').eta, 0.69);
  assert.ok(r.warnings.some((w) => /atypický/i.test(w)));
  // 1. obvod 2,5 × 2,5 kolem paty Ø 0,5 → místy jen 1,00 m → v pořádku; menší čtverec → varování
  const close = C.computeEarthing({ rho: 236.8, building: 'dts_1sloup', system: 'KK', Dbase: 0.5,
    custom: { rings: [rect(1.6, 1.6), L] } });
  assert.ok(close.warnings.some((w) => /1\. obvod je místy jen 0,55 m/.test(w)), close.warnings.join(' | '));
  assert.throws(() => C.computeEarthing({ rho: 100, building: 'dts_1sloup', system: 'KK', Dbase: 0.5,
    custom: { rings: [L, rect(2.5, 2.5)] } }), /obepínat/);
  // výkopy z obvodu polygonu
  const t = C.trenches(r.geometry, 'KK');
  near(t.segments[1].L, 26, 'obvod L-tvaru 26 m', 1e-9);
});

test('Sloupy KL A0201.201A str. 9 – 21 typů, hodnoty obou výrobců', () => {
  assert.strictEqual(C.CONFIG.POLES.length, 21);
  assert.strictEqual(C.CONFIG.POLE_BASE_D, 0.5);
  const p = C.poleInfo('12/10', 0);
  assert.deepStrictEqual([p.l, p.F, p.h, p.d1, p.d2, p.m], [12.0, 10, 2.0, 222, 363, 1872]);
  const e = C.poleInfo('12/10', 1);
  assert.deepStrictEqual([e.l, e.h, e.d2, e.m], [12.1, 2.0, 392, 1820]);
  const q = C.poleInfo('9/12', 1); // ELV: h 2,0 (Majdalena 1,8)
  assert.strictEqual(q.h, 2.0); assert.strictEqual(C.poleInfo('9/12', 0).h, 1.8);
  assert.strictEqual(C.poleInfo('10,5/25', 1).d2, 408);
  assert.strictEqual(C.poleInfo('13,5/10', 0).d2, 378);
  assert.strictEqual(C.poleInfo('neexistuje', 0), null);
  // výpočet DTS jednosloupové s patou 0,5 m se nemění (Rkk 17,64 Ω)
  near(C.computeEarthing({ rho: 236.8, building: 'dts_1sloup', system: 'KK', Dbase: C.CONFIG.POLE_BASE_D }).R, 17.64, 'Rkk');
});
