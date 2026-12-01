// Úplné porovnání s tabulkami výsledků PNE 33 0000-4 ed.6 (tab. 3.10–3.13, 7.1–7.3) pro všech 7 modelů půdy.
// Tolerance: max(0,03 Ω; 0,3 %) – norma zaokrouhluje mezivýsledky jinak (např. Rt 133,15 vs 133,12).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../calc-core.js');

const RHO = [236.8, 114.9, 210.4, 50.0, 195.7, 168.9, 373.0];
const T = {
  '3.10 sloup – dva kruhy':        { p: { building: 'dts_1sloup', system: 'KK', Dbase: 0.5 }, cols: ['R1', 'R2', 'ROO'],
    rows: [[43.55, 19.75, 17.64], [21.12, 9.58, 8.56], [38.69, 17.54, 15.67], [9.19, 4.17, 3.72], [35.98, 16.31, 14.58], [31.07, 14.09, 12.59], [68.59, 31.10, 27.79]] },
  '3.11 sloup – tři kruhy':        { p: { building: 'dts_1sloup', system: 'KKK', Dbase: 0.5 }, cols: ['R3', 'ROOO'],
    rows: [[13.07, 11.04], [6.34, 5.35], [11.61, 9.81], [2.76, 2.33], [10.79, 9.12], [9.32, 7.87], [20.58, 17.39]] },
  '3.12 sloup – dva kruhy + 8 tyčí': { p: { building: 'dts_1sloup', system: 'KKT', Dbase: 0.5, nRods: 8, etaTnOverride: 0.72 }, cols: ['Rt', 'Rtn', 'ROT'],
    rows: [[133.15, 23.12, 15.16], [64.57, 11.21, 7.35], [118.27, 20.53, 13.47], [28.11, 4.88, 3.20], [109.99, 19.10, 12.52], [94.97, 16.49, 10.81], [209.69, 36.40, 23.88]] },
  '3.13 sloup – dva kruhy + pásek': { p: { building: 'dts_1sloup', system: 'KKP', Dbase: 0.5, nStrips: 1, Lp: 12.5 }, cols: ['Rp', 'ROP'],
    rows: [[29.44, 12.98], [14.28, 6.29], [26.15, 11.53], [6.21, 2.74], [24.32, 10.72], [21.00, 9.26], [46.36, 20.44]] },
  '7.1 kiosk – dva obvody':        { p: { building: 'dts_kiosk', system: 'KK', a1: 5.5, b1: 5, a2: 7.5, b2: 7 }, cols: ['R1', 'R2', 'ROO'],
    rows: [[21.89, 16.37, 13.58], [10.62, 7.94, 6.58], [19.45, 14.54, 12.06], [4.62, 3.46, 2.87], [18.09, 13.53, 11.21], [15.62, 11.68, 9.68], [34.48, 25.78, 21.38]] },
  '7.2 kiosk – obvody + 2 pásky':  { p: { building: 'dts_kiosk', system: 'KKP', a1: 5.5, b1: 5, a2: 7.5, b2: 7, nStrips: 2, Lp: 12.5 }, cols: ['Rp', 'Rpn', 'ROP'],
    rows: [[29.44, 15.33, 9.23], [14.28, 7.44, 4.48], [26.15, 13.62, 8.20], [6.21, 3.24, 1.95], [24.32, 12.67, 7.63], [21.00, 10.94, 6.58], [46.36, 24.15, 14.54]] },
  '7.3 kiosk – obvody + 10 tyčí':  { p: { building: 'dts_kiosk', system: 'KKT', a1: 5.5, b1: 5, a2: 7.5, b2: 7, nRods: 10, etaTnOverride: 0.70 }, cols: ['Rt', 'Rtn', 'ROT'],
    rows: [[133.15, 19.02, 12.00], [64.57, 9.22, 5.82], [118.27, 16.90, 10.66], [28.11, 4.02, 2.53], [109.99, 15.71, 9.92], [94.97, 13.57, 8.56], [209.69, 29.96, 18.90]] }
};

for (const [name, t] of Object.entries(T)) {
  test(`PNE 33 0000-4 tab. ${name} – všech 7 modelů půdy`, () => {
    t.rows.forEach((exp, i) => {
      const r = C.computeEarthing(Object.assign({ rho: RHO[i] }, t.p));
      t.cols.forEach((k, j) => {
        const v = k === 'ROO' || k === 'ROOO' || k === 'ROP' || k === 'ROT' ? r.R : r.steps.find((s) => s.key === k).value;
        const tol = Math.max(0.03, exp[j] * 0.003);
        assert.ok(Math.abs(v - exp[j]) <= tol, `ρ ${RHO[i]}: ${k} = ${v.toFixed(2)}, norma ${exp[j]} (tol. ${tol.toFixed(2)})`);
      });
    });
  });
}
