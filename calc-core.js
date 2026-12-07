/*
 * calc-core.js – výpočetní jádro kalkulačky uzemnění DTS/ÚS (SB projekt), verze 2
 *
 * Bez DOM. Funguje v prohlížeči (window.CalcCore) i v Node (require).
 *
 * Reference (čísla vzorců/tabulek podle zadání; čísla stran ověřit proti dodaným PDF):
 *   PNE 33 0000-4 ed.6  – vzorce 3-1 … 3-15, tab. 3.4–3.7, graf P1 (příloha A, str. 40)
 *   PNE 33 0000-1 ed.7  – obr. 2 (koeficient K, str. 43), čl. 3.4.3.1.2 c)
 *   ČEZd TST 0017r00    – kap. 3.3.6, 3.2.6.2
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CalcCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // KONFIGURACE
  // ---------------------------------------------------------------------------
  var CONFIG = {
    NORMS: [
      'PNE 33 0000-4 ed.6',
      'PNE 33 0000-1 ed.7 (vč. opravy 1)',
      'PNE 33 3301-1 ed.2',
      'ČEZd TST 0017r00'
    ],

    // Pásek FeZn 30×4: náhradní průměr d = polovina šířky
    D_STRIP: 0.015,
    // Hloubky uložení obvodů 1 / 2 / 3 [m]
    Z: [0.6, 0.8, 1.0],
    // Tyč SR02 (T 30×30 mm)
    ROD_L: 1.5,
    ROD_D: 0.030,

    // Limit zemního odporu: PNE 33 3301-1 ed.2 čl. 5.1, vzorec (3), tab. 5.1:
    //   R_tMAX = 2 · U_vTp / I_RES   (kompenzovaná síť, zemní spojení, bez zemnicích lan)
    // DTS se společným uzemněním vn a nn = oblast A → U_vTp = 75 V; s I_RES = 30 A → 5 Ω.
    // Platí i pro podpěrné body vedení vn (ÚS). Pro příhradové a hraněné stožáry při ρ < 50 Ωm
    // se doporučuje přísnější 1,5 · U_vTp (čl. 5.1.1).
    RTMAX_FACTOR: 2,
    RTMAX_FACTOR_STRICT: 1.5,
    RHO_LOW_STRICT: 50,

    // Zemní proud I_E / I_RES [A] – min. 30 A dle TST 0017 kap. 3.2.6.2 (vyšší skutečný → vyšší)
    IE_MIN: 30,
    U_VTP_OPTIONS: [75, 150],
    // ÚS (úsekový spínač): předpokládané dovolené dotykové napětí pevně 150 V – venkovní vedení vn
    // v obcích / u silnic, lidé obutí: PNE 33 0000-1 ed.7 tab. č. 4, bod 2 b); TST 0017 čl. 3.2.6.2.3
    // („vychází se z tabulky uvedené v PNE 33 0000-1“). ÚS se posuzuje jen podmínkou
    // R_E ≤ k · U_vTp / I_E (PNE 33 0000-1 čl. 3.4.3.1.2 c)); R_tMAX se u ÚS nepočítá.
    U_VTP_US: 150,
    U_VTP_US_CLAUSE: 'úsekový spínač – venkovní vedení vn v obcích, PNE 33 0000-1 ed.7 tab. č. 4 bod 2 b); ČEZd TST 0017r00 čl. 3.2.6.2.3',
    // ÚS – prostředí podle PNE 33 0000-1 ed.7 tab. č. 4, bod 2 (venkovní vedení vn) a PNE 33 3301-1 ed.2 kap. 5:
    //   A – lidé s bosýma nohama 75 V, B – obce / lidé obutí 150 V, C – odlehlá místa: U_vTp se vypočte (vzorec (1))
    US_ENV: {
      A: { UvTp: 75, label: 'Bosí lidé', clause: 'PNE 33 0000-1 ed.7 tab. č. 4 bod 2 a); PNE 33 3301-1 ed.2 kap. 5 A)',
        text: 'hřiště, plavecké bazény, kempy, rekreační plochy a podobná místa, kde se mohou vyskytovat lidé s bosýma nohama' },
      B: { UvTp: 150, label: 'Obec – lidé obutí', clause: 'PNE 33 0000-1 ed.7 tab. č. 4 bod 2 b); PNE 33 3301-1 ed.2 kap. 5 B)',
        text: 'města, obce, místa zastavěná nedaleko měst a obcí, poblíž silnic a turistických tras – lidé jsou obutí' },
      C: { UvTp: null, label: 'Odlehlé místo', clause: 'PNE 33 0000-1 ed.7 tab. č. 4 bod 2 c) a příloha č. 10 (A.3); PNE 33 3301-1 ed.2 kap. 5 C), vzorec (1)',
        text: 'místa, kde se lidé vyskytují zřídka a lze předpokládat, že jsou obutí – U_vTp se vypočte z rezistivity povrchové vrstvy' }
    },
    // Odlehlá místa – PNE 33 0000-1 ed.7 poznámka 4) k tabulce č. 4 (vzdálenosti od nejbližší neživé části podpěrného bodu)
    US_REMOTE_DEF: [
      'místa v nezastavěných prostorách (např. pole) ve vzdálenosti větší než 10 m od okraje dálnic, silnic a místních komunikací',
      'místa dále než 50 m od soustředěné občanské a bytové zástavby',
      'místa dále než 25 m od jednotlivých osamělých budov a továrních objektů mimo soustředěnou zástavbu',
      'místa dále než 50 m od okraje volných rekreačních a sportovních ploch mimo soustředěnou zástavbu (areály zdraví, jednoduchá hřiště, parkové plochy ap.)',
      'účelové komunikace určené pro obhospodařování polních a lesních pozemků',
      'cyklostezky'
    ],
    // U_vTp pro odlehlá místa: U_vTp = U_Tp · (1 + (R_F1 + 1,5·ρ_S) / Z_T) – PNE 33 3301-1 ed.2 vzorec (1) s U_Tp = 75 V
    // (PNE 33 0000-1 příl. 10 uvádí 80 V; 75 V je přísnější a odpovídá tab. č. 4). Z_T = 1500 Ω, R_F1 = 1000 Ω (boty).
    US_REMOTE: { UTp: 75, ZT: 1500, RF1: 1000, kRF2: 1.5 },
    // Předpokládané dotykové napětí U_vT = k_kr · k_ρ1 · ρ1 · I_RES (· R_t / R_t_kr) – PNE 33 3301-1 ed.2 vzorce (16)–(19), tab. 7.2
    K_KR: { 1: 0.075, 2: 0.015, 3: 0.006 },

    // Betonové sloupy vn/nn – ČEZd KL A0201.201A, str. 9/12 „Parametry betonových sloupů“.
    // Dvojice hodnot: [Sloupárna Majdalena (modrá), ELV Produkt (červená)].
    // [typ m/kN, l [m], F [kN], h – hloubka založení [m], d1 – průměr vrcholu [mm], d2 – průměr paty [mm], Sv [m²], m [kg]]
    // U DTS jednosloupové je pata pro výpočet zemniče pevně POLE_BASE_D = 0,5 m; sloup je informativní.
    POLE_BASE_D: 0.5,
    POLE_MAKERS: ['Sloupárna Majdalena', 'ELV Produkt'],
    POLES: [
      ['9/3', [9.0, 9.1], 3.0, [1.6, 1.6], [180, 180], [302, 309], 1.8, [884, 870]],
      ['9/6', [9.0, 9.1], 6.0, [1.6, 1.6], [222, 220], [332, 349], 2.1, [1194, 1170]],
      ['9/10', [9.0, 9.1], 10.0, [1.8, 1.8], [222, 220], [332, 349], 2.1, [1242, 1190]],
      ['9/12', [9.0, 9.1], 12.0, [1.8, 2.0], [222, 220], [332, 349], 2.1, [1255, 1290]],
      ['9/15', [9.0, 9.1], 15.0, [1.8, 2.0], [222, 220], [332, 349], 2.1, [1280, 1300]],
      ['9/20', [9.0, 9.1], 20.0, [2.0, 2.0], [222, 220], [332, 349], 2.1, [1320, 1330]],
      ['10,5/3', [10.5, 10.6], 3.0, [1.8, 1.8], [180, 180], [317, 330], 2.2, [1097, 1140]],
      ['10,5/6', [10.5, 10.6], 6.0, [1.8, 2.0], [222, 220], [347, 370], 2.6, [1455, 1420]],
      ['10,5/10', [10.5, 10.6], 10.0, [2.0, 2.0], [222, 220], [347, 370], 2.6, [1544, 1450]],
      ['10,5/12', [10.5, 10.6], 12.0, [2.0, 2.0], [222, 220], [347, 370], 2.6, [1550, 1490]],
      ['10,5/15', [10.5, 10.6], 15.0, [2.0, 2.0], [222, 220], [347, 370], 2.6, [1590, 1550]],
      ['10,5/20', [10.5, 10.6], 20.0, [2.0, 2.0], [222, 220], [347, 370], 2.6, [1733, 1670]],
      ['10,5/25', [10.5, 10.6], 25.0, [2.0, 2.0], [244, 250], [378, 408], 2.8, [2160, 2230]],
      ['12/3', [12.0, 12.1], 3.0, [2.0, 2.0], [180, 180], [332, 352], 2.7, [1323, 1360]],
      ['12/6', [12.0, 12.1], 6.0, [2.0, 2.0], [222, 220], [363, 392], 3.1, [1726, 1790]],
      ['12/10', [12.0, 12.1], 10.0, [2.0, 2.0], [222, 220], [363, 392], 3.1, [1872, 1820]],
      ['12/12', [12.0, 12.1], 12.0, [2.0, 2.0], [222, 220], [363, 392], 3.1, [1872, 1830]],
      ['12/15', [12.0, 12.1], 15.0, [2.0, 2.0], [222, 220], [363, 392], 3.1, [1920, 1880]],
      ['12/20', [12.0, 12.1], 20.0, [2.0, 2.0], [222, 220], [363, 392], 3.1, [1980, 2000]],
      ['13,5/6', [13.5, 13.6], 6.0, [2.0, 2.0], [222, 220], [378, 413], 3.7, [2083, 2150]],
      ['13,5/10', [13.5, 13.6], 10.0, [2.0, 2.0], [222, 220], [378, 413], 3.7, [2120, 2180]]
    ],

    // OTEVŘENÝ BOD 2: koeficient K podle měsíce – obr. č. 2 PNE 33 0000-1 ed.7 (str. 43), čl. 6.3.2.2.
    // Hodnoty dle zadání (tolerance ±0,05). Kontrolní digitalizace obr. 2 (hodnota na svislé
    // čáře měsíce, přesnost skenu cca ±0,02):
    //   dest:  1.28 1.29 1.37 1.50 1.67 1.86 1.99 1.98 1.83 1.61 1.44 1.32
    //   sucho: 1.00 1.01 1.06 1.13 1.22 1.32 1.39 1.37 1.28 1.18 1.10 1.04
    // Rozdíl > 0,05 byl jen dest červen (zadání 1,8 vs ~1,86) – rozhodnutím uživatele opraveno na 1,9.
    // Ostatní hodnoty dle zadání.
    SEASONAL_K: {
      dest:  [1.3, 1.3, 1.4, 1.5, 1.7, 1.9, 2.0, 2.0, 1.8, 1.6, 1.4, 1.3],
      sucho: [1.0, 1.0, 1.05, 1.1, 1.2, 1.3, 1.4, 1.4, 1.3, 1.2, 1.1, 1.05]
    },

    // Tab. 3.4 – činitel využití n pásků
    ETA_PN: { 1: 1.0, 2: 0.96, 3: 0.78, 4: 0.75 },
    // Tab. 3.5 – dva obvody
    ETA_OO: { circle: 0.77, nonCircle: 0.69, meshWithRing: 0.77 },
    // Odst. 3.4.4 – tři kruhy
    ETA_OOO: 0.68,
    // Tab. 3.6 – obvod + pásky (pro 3 a 4 pásky norma neuvádí)
    ETA_OP: { 1: 0.85, 2: 0.78 },
    // Tab. 3.7 – obvod + tyče (norma uvádí jen 4 a 8–10 tyčí)
    ETA_OT: { 4: 0.74, 8: 0.66, 9: 0.66, 10: 0.66 },

    // ÚS: R_E,max = k · U_vTp / I_E – činitel k (PNE 33 0000-1 čl. 3.4.3.1.2 c), TST 0017 3.2.6.2)
    K_US: { rod: 1.5, radial: 2, ring: 3, twoRings: 5, threeRings: 7.5 },

    // Režim B: rozptyl hodnot, nad který se zobrazí varování ((max−min)/průměr)
    MODE_B_SPREAD_WARN: 0.3,

    // OTEVŘENÝ BOD 3: graf P1 (PNE 33 0000-4 ed.6, příloha A, str. 40) – η_tn(n) pro konstantní a/L.
    // Digitalizováno z vektorového grafu v PDF podle barev křivek (přesnost cca ±0,003);
    // body ze zadání (n = 4/10/16/25) sedí do ±0,002. Křivky a/L = 0,5 a 0,25 končí na η = 0,5.
    P1: [
      { aL: 0.25, pts: [[4, 0.545], [5, 0.502]] },
      { aL: 0.5,  pts: [[4, 0.594], [5, 0.558], [6, 0.528], [7, 0.505]] },
      { aL: 1,    pts: [[4, 0.717], [5, 0.688], [6, 0.664], [7, 0.644], [8, 0.627], [9, 0.613], [10, 0.601], [11, 0.590], [12, 0.580], [13, 0.570], [14, 0.562], [15, 0.555], [16, 0.548], [17, 0.541], [18, 0.535], [19, 0.530], [20, 0.524], [21, 0.520], [22, 0.515], [23, 0.511], [24, 0.506], [25, 0.502]] },
      { aL: 2,    pts: [[4, 0.857], [5, 0.834], [6, 0.814], [7, 0.798], [8, 0.785], [9, 0.773], [10, 0.763], [11, 0.753], [12, 0.745], [13, 0.737], [14, 0.730], [15, 0.724], [16, 0.718], [17, 0.712], [18, 0.707], [19, 0.702], [20, 0.697], [21, 0.693], [22, 0.689], [23, 0.685], [24, 0.681], [25, 0.678]] },
      { aL: 3,    pts: [[4, 0.921], [5, 0.904], [6, 0.888], [7, 0.876], [8, 0.865], [9, 0.856], [10, 0.847], [11, 0.840], [12, 0.833], [13, 0.827], [14, 0.822], [15, 0.817], [16, 0.812], [17, 0.807], [18, 0.803], [19, 0.799], [20, 0.795], [21, 0.792], [22, 0.788], [23, 0.785], [24, 0.782], [25, 0.779]] }
    ],

    // Ztížené půdní podmínky (PNE 33 0000-1 čl. 3.4.3.1.3; TST 0017 kap. 3.3.6.2)
    RHO_DIFFICULT: 200
  };

  var PI = Math.PI;

  // ---------------------------------------------------------------------------
  // Pomocné
  // ---------------------------------------------------------------------------
  function fmt(x, dec) {
    if (x === null || x === undefined || !isFinite(x)) return '–';
    if (dec === undefined) dec = 2;
    return x.toFixed(dec).replace('-', '−').replace('.', ',');
  }
  function parallel(a, b) { return a * b / (a + b); }
  /** Zaokrouhlení mezivýsledků jako v ručním výpočtu normy – vzorce v protokolu pak sedí na číslice. */
  function r2(x) { return Math.round((x + Number.EPSILON) * 100) / 100; }
  function r1(x) { return Math.round((x + Number.EPSILON) * 10) / 10; }
  function err(msg) { var e = new Error(msg); e.userError = true; return e; }

  // ---------------------------------------------------------------------------
  // REZISTIVITA
  // ---------------------------------------------------------------------------
  function seasonalK(month, condition) {
    var tab = CONFIG.SEASONAL_K[condition === 'sucho' ? 'sucho' : 'dest'];
    if (!(month >= 1 && month <= 12)) throw err('Neplatný měsíc měření.');
    return tab[month - 1];
  }

  /** (3-1) harmonický průměr */
  function harmonicMean(values) {
    var s = 0;
    values.forEach(function (v) { s += 1 / v; });
    return values.length / s;
  }

  /**
   * Režim A – měření s více rozestupy (čl. 3.2.1).
   * @param {Array<{spacing:number, value:number}>} meas  libovolný počet dvojic (i opakovaná měření)
   * @param {{applySeasonal?:boolean, month?:number, condition?:'sucho'|'dest'}} opt
   */
  function resistivityA(meas, opt) {
    opt = opt || {};
    if (!meas || meas.length < 2) throw err('Zadejte alespoň dvě dvojice rozestup / rezistivita.');
    meas.forEach(function (m) {
      if (!(m.spacing > 0) || !(m.value > 0)) throw err('Rozestupy i hodnoty rezistivity musí být kladné.');
    });
    var warnings = [];
    var K = opt.applySeasonal ? seasonalK(opt.month, opt.condition) : 1;

    // K se použije POUZE na hodnoty s rozestupem 1 m
    var rows = meas.map(function (m) {
      var k = (opt.applySeasonal && m.spacing === 1) ? K : 1;
      return { spacing: m.spacing, measured: m.value, K: k, used: m.value * k };
    });
    if (opt.applySeasonal && !rows.some(function (r) { return r.spacing === 1; })) {
      warnings.push('Koeficient počasí se aplikuje jen na rozestup 1 m, který nebyl zadán – K nebyl použit.');
    }

    var rhoVyp = harmonicMean(rows.map(function (r) { return r.used; }));

    // Trend půdy – ze změřených hodnot BEZ koeficientu K (rozhodnutí uživatele: K zvyšuje jen ρ1m
    // a uměle by posouval model k HoL); po rozestupech, při opakování harmonický průměr.
    var bySp = {};
    rows.forEach(function (r) { (bySp[r.spacing] = bySp[r.spacing] || []).push(r.measured); });
    var spacings = Object.keys(bySp).map(Number).sort(function (a, b) { return a - b; });
    var profile = spacings.map(function (s) { return { spacing: s, rho: harmonicMean(bySp[s]) }; });

    var model = 'homogenni', delta = null, inconclusive = false;
    if (profile.length >= 2) {
      // (3-2): Δρ15 = (ρ5m − ρ1m)/ρ1m. Jsou-li změřeny rozestupy 1 a 5 m, použijí se ty
      // (tab. 3.2: 1/5/8 m → Δρ15 = −0,7); jinak nejmenší vs. největší rozestup.
      var p1 = bySp[1] ? harmonicMean(bySp[1]) : null, p5 = bySp[5] ? harmonicMean(bySp[5]) : null;
      var first = p1 !== null && p5 !== null ? p1 : profile[0].rho;
      var last = p1 !== null && p5 !== null ? p5 : profile[profile.length - 1].rho;
      delta = (last - first) / first;
      var dec = true, inc = true;
      for (var i = 1; i < profile.length; i++) {
        if (!(profile[i].rho < profile[i - 1].rho)) dec = false;
        if (!(profile[i].rho > profile[i - 1].rho)) inc = false;
      }
      var nonInc = true, nonDec = true;
      for (i = 1; i < profile.length; i++) {
        if (profile[i].rho > profile[i - 1].rho) nonInc = false;
        if (profile[i].rho < profile[i - 1].rho) nonDec = false;
      }
      if (delta < 0 && Math.abs(delta) > 0.4 && dec) model = 'HoL';
      else if (delta > 0 && Math.abs(delta) > 0.2 && inc) model = 'LoH';
      else if (!nonInc && !nonDec && profile.length >= 3) {
        inconclusive = true;
        warnings.push('Nejednoznačný trend rezistivity – měření neprůkazné. Doporučeno měření opakovat, pootočit linii o 90°. Model půdy uvažován jako homogenní.');
      }
    }
    if (profile.length < 3) {
      warnings.push('Pro určení modelu půdy jsou potřeba alespoň tři různé rozestupy (1, 3, 5 m).');
    }
    if (model === 'HoL') {
      warnings.push('Model půdy HoL (nahoře vyšší rezistivita): chyby výpočtu často 20–30 %. Tyče jsou u HoL doporučeny.');
    } else if (model === 'LoH') {
      warnings.push('Model půdy LoH (nahoře nižší rezistivita): chyby výpočtu často 20–30 %, odpor se podhodnocuje. Tyče u LoH nejsou doporučeny.');
    }

    return {
      mode: 'A', rhoVyp: rhoVyp, K: K, applySeasonal: !!opt.applySeasonal,
      rows: rows, profile: profile, delta15: delta, model: model,
      inconclusive: inconclusive, warnings: warnings
    };
  }

  /**
   * Režim B – jedno měření 1 m ve 2–4 směrech (čl. 3.2.2).
   * @param {Array<{value:number, excluded?:boolean}>} vals
   */
  function resistivityB(vals, opt) {
    opt = opt || {};
    if (!vals || vals.length < 2 || vals.length > 4) throw err('Zadejte 2 až 4 hodnoty ze dvou na sebe kolmých směrů.');
    vals.forEach(function (v) { if (!(v.value > 0)) throw err('Hodnoty rezistivity musí být kladné.'); });
    var warnings = [];
    var K = opt.applySeasonal ? seasonalK(opt.month, opt.condition) : 1;
    var rows = vals.map(function (v) {
      return { spacing: 1, measured: v.value, K: K, used: v.value * K, excluded: !!v.excluded };
    });
    var inc = rows.filter(function (r) { return !r.excluded; });
    if (inc.length < 1) throw err('Všechny hodnoty jsou vyloučené.');
    if (inc.length < 2) warnings.push('Po vyloučení extrémů zůstala jen jedna hodnota.');
    var sum = 0; inc.forEach(function (r) { sum += r.used; });
    var rhoVyp = sum / inc.length;
    var mn = Math.min.apply(null, inc.map(function (r) { return r.measured; }));
    var mx = Math.max.apply(null, inc.map(function (r) { return r.measured; }));
    var mean = sum / inc.length / K;
    if ((mx - mn) / mean > CONFIG.MODE_B_SPREAD_WARN) {
      warnings.push('Hodnoty z jednotlivých směrů se výrazně rozcházejí – zvažte vyloučení extrému nebo měření 1/3/5 m.');
    }
    return {
      mode: 'B', rhoVyp: rhoVyp, K: K, applySeasonal: !!opt.applySeasonal,
      rows: rows, delta15: null, model: 'homogenni', inconclusive: false, warnings: warnings
    };
  }

  /**
   * Jedna naměřená hodnota (postup měření je u SB projekt vždy stejný):
   * ρ_vyp = ρ_naměřená · K (PNE 33 0000-1 ed.7 čl. 6.3.2.2). Model půdy nelze určit → homogenní.
   */
  function resistivityMeasured(value, opt) {
    opt = opt || {};
    if (!(value > 0)) throw err('Zadejte naměřenou rezistivitu půdy.');
    var K = opt.applySeasonal ? seasonalK(opt.month, opt.condition) : 1;
    return {
      mode: 'M', rhoVyp: value * K, K: K, applySeasonal: !!opt.applySeasonal,
      rows: [{ spacing: null, measured: value, K: K, used: value * K }],
      delta15: null, model: 'homogenni', inconclusive: false, warnings: []
    };
  }

  // ---------------------------------------------------------------------------
  // ZÁKLADNÍ PRVKY (PNE 33 0000-4 kap. 3.3)
  // ---------------------------------------------------------------------------
  /** (3-3) vodorovný pásek */
  function Rstrip(rho, L, z, d) {
    d = d || CONFIG.D_STRIP;
    return rho / (2 * PI * L) * (Math.log(2 * L / d) + Math.log(L / (2 * z)));
  }
  /** (3-4) kruhový obvod */
  function Rring(rho, D, z, d) {
    d = d || CONFIG.D_STRIP;
    return rho / (2 * PI * PI * D) * (Math.log(8 * D / d) + Math.log(PI * D / (2 * z)));
  }
  /** (3-5) svislá tyč */
  function Rrod(rho, L, d) {
    L = L || CONFIG.ROD_L; d = d || CONFIG.ROD_D;
    return rho / (2 * PI * L) * Math.log(4 * L / d);
  }
  /** (3-7) náhradní průměr nekruhového obvodu */
  function Deq(a, b) { return Math.sqrt(4 * a * b / PI); }

  // ── Polygony (atypický tvar zemniče – čl. 3.3.1: náhradní průměr z plochy) ──
  function polyArea(pts) {
    var a = 0;
    for (var i = 0; i < pts.length; i++) { var p = pts[i], n = pts[(i + 1) % pts.length]; a += p[0] * n[1] - n[0] * p[1]; }
    return Math.abs(a) / 2;
  }
  function polyPerimeter(pts) {
    var l = 0;
    for (var i = 0; i < pts.length; i++) { var p = pts[i], n = pts[(i + 1) % pts.length]; l += Math.hypot(n[0] - p[0], n[1] - p[1]); }
    return l;
  }
  function pointInPoly(x, y, pts) {
    var inside = false;
    for (var i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      var xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function distPointSeg(px, py, a, b) {
    var dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    var t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2)) : 0;
    return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
  }
  /** Nejmenší vzdálenost polygonu od paty (kruh o poloměru r0) nebo od obdélníku a0×b0 kolem počátku. */
  function minClearance(pts, base) {
    var best = Infinity, i, k;
    for (i = 0; i < pts.length; i++) {
      var a = pts[i], b = pts[(i + 1) % pts.length];
      for (k = 0; k <= 20; k++) {
        var x = a[0] + (b[0] - a[0]) * k / 20, y = a[1] + (b[1] - a[1]) * k / 20, d;
        if (base.r0 != null) d = Math.hypot(x, y) - base.r0;
        else { var ex = Math.max(Math.abs(x) - base.a0 / 2, 0), ey = Math.max(Math.abs(y) - base.b0 / 2, 0); d = Math.hypot(ex, ey); }
        if (d < best) best = d;
      }
    }
    return best;
  }

  /** (3-11) rozteč tyčí na obvodu o poloměru R */
  function rodSpacing(R, n) {
    var phi = 2 * PI / n;
    return R * Math.sqrt(2 - 2 * Math.cos(phi));
  }

  /** Graf P1: η_tn(n, a/L). Lineárně v n podél křivky (hustá digitalizace), lineárně v a/L mezi křivkami. */
  function etaTn(n, aL) {
    var warnings = [];
    var curves = CONFIG.P1;
    function onCurve(c) {
      var p = c.pts;
      if (n < p[0][0]) { warnings.push('n = ' + n + ' je mimo rozsah grafu P1 – použit okraj křivky.'); return p[0][1]; }
      if (n > p[p.length - 1][0]) {
        warnings.push('Pro a/L = ' + fmt(c.aL) + ' graf P1 končí u n = ' + p[p.length - 1][0] + ' – použita okrajová hodnota.');
        return p[p.length - 1][1];
      }
      for (var i = 1; i < p.length; i++) {
        if (n <= p[i][0]) {
          var t = (n - p[i - 1][0]) / (p[i][0] - p[i - 1][0]);
          return p[i - 1][1] + t * (p[i][1] - p[i - 1][1]);
        }
      }
      return p[p.length - 1][1];
    }
    var lo = curves[0], hi = curves[curves.length - 1];
    var value;
    if (aL <= lo.aL) {
      if (aL < lo.aL) warnings.push('a/L = ' + fmt(aL) + ' je pod rozsahem grafu P1 – použita okrajová křivka a/L = ' + fmt(lo.aL) + '.');
      value = onCurve(lo);
    } else if (aL >= hi.aL) {
      if (aL > hi.aL) warnings.push('a/L = ' + fmt(aL) + ' je nad rozsahem grafu P1 – použita okrajová křivka a/L = ' + fmt(hi.aL, 0) + '.');
      value = onCurve(hi);
    } else {
      for (var i = 1; i < curves.length; i++) {
        if (aL <= curves[i].aL) {
          var c0 = curves[i - 1], c1 = curves[i];
          var t = (aL - c0.aL) / (c1.aL - c0.aL);
          value = onCurve(c0) + t * (onCurve(c1) - onCurve(c0));
          break;
        }
      }
    }
    return { value: value, warnings: warnings };
  }

  // ---------------------------------------------------------------------------
  // GEOMETRIE
  // ---------------------------------------------------------------------------
  /** Sloupové/stožárové: kruhy 1 / 3 / 5 m od neživých částí */
  function poleGeometry(Dbase) {
    if (!(Dbase > 0)) throw err('Zadejte průměr paty sloupu / základu.');
    var D1 = Dbase + 2, D2 = D1 + 4, D3 = D2 + 4;
    return { D1: D1, D2: D2, D3: D3 };
  }
  /** Parametry sloupu z KL A0201.201A pro výrobce (0 = Majdalena, 1 = ELV). */
  function poleInfo(typ, maker) {
    var row = CONFIG.POLES.filter(function (r) { return r[0] === typ; })[0];
    if (!row) return null;
    var i = maker === 1 ? 1 : 0;
    return { typ: row[0], maker: CONFIG.POLE_MAKERS[i], l: row[1][i], F: row[2], h: row[3][i], d1: row[4][i], d2: row[5][i], Sv: row[6], m: row[7][i] };
  }
  /** Kiosk: pomocná funkce – obvody 1 m a 2 m od půdorysu a×b */
  function kioskFromFootprint(a, b) {
    return { a1: a + 2, b1: b + 2, a2: a + 4, b2: b + 4 };
  }

  var BUILDINGS = {
    dts_1sloup: { label: 'DTS jednosloupová', shape: 'pole', us: false },
    dts_stozar: { label: 'DTS stožárová', shape: 'pole', us: false, tower: true },
    dts_kiosk:  { label: 'DTS kiosková / zděná', shape: 'kiosk', us: false },
    us_1sloup:  { label: 'ÚS jednosloupová', shape: 'pole', us: true },
    us_stozar:  { label: 'ÚS stožárová', shape: 'pole', us: true, tower: true }
  };
  var SYSTEMS = {
    KK:  { label: 'Dvojitý kruh / obvod', kUS: 'twoRings', rods: false },
    KKP: { label: 'Dvojitý kruh / obvod + pásky', kUS: 'twoRings', rods: false },
    KKT: { label: 'Dvojitý kruh / obvod + tyče', kUS: 'twoRings', rods: true },
    KKK: { label: 'Trojitý kruh', kUS: 'threeRings', rods: false }
  };

  // ---------------------------------------------------------------------------
  // VÝPOČET UZEMNĚNÍ (kap. 3.4)
  // ---------------------------------------------------------------------------
  /**
   * @param {object} p
   *   rho        výpočtová rezistivita [Ωm]
   *   building   klíč z BUILDINGS
   *   system     'KK' | 'KKP' | 'KKT' | 'KKK'
   *   Dbase      (sloup) průměr paty [m]
   *   a1,b1,a2,b2 (kiosk) rozměry vnitřního / vnějšího obvodu [m]
   *   nStrips, Lp       (KKP) počet pásků 1–2, délka pásku [m]
   *   nRods             (KKT) 4 nebo 8–10
   *   etaTnOverride     (KKT) ruční η_tn
   * @returns {{R:number, steps:Array, warnings:string[], geometry:object}}
   */
  function computeEarthing(p) {
    var b = BUILDINGS[p.building];
    if (!b) throw err('Neznámý typ stavby.');
    var sys = SYSTEMS[p.system];
    if (!sys) throw err('Neznámý typ zemniče.');
    if (!(p.rho > 0)) throw err('Výpočtová rezistivita musí být kladná.');
    var rho = p.rho, Z = CONFIG.Z, steps = [], warnings = [];
    // p.exact = true → bez zaokrouhlování mezivýsledků (jinak na 0,01 jako v normě)
    var q = p.exact ? function (x) { return x; } : r2;
    var pole = b.shape === 'pole';
    var geo = { shape: b.shape };

    // 1) obvody
    var D1, D2;
    if (pole) {
      var g = poleGeometry(p.Dbase);
      D1 = g.D1; D2 = g.D2; geo.Dbase = p.Dbase; geo.D3 = g.D3;
    } else {
      if (p.system === 'KKK') throw err('Trojitý obvod je definován jen pro sloupové / stožárové stavby.');
      ['a1', 'b1', 'a2', 'b2'].forEach(function (k) { if (!(p[k] > 0)) throw err('Zadejte rozměry obou obvodů.'); });
      if (!(p.a2 > p.a1 && p.b2 > p.b1)) throw err('Vnější obvod musí být větší než vnitřní.');
      D1 = q(Deq(p.a1, p.b1)); D2 = q(Deq(p.a2, p.b2));
      geo.a1 = p.a1; geo.b1 = p.b1; geo.a2 = p.a2; geo.b2 = p.b2;
      steps.push({ key: 'D1', eq: '3-7', a: p.a1, b: p.b1, value: D1 });
      steps.push({ key: 'D2', eq: '3-7', a: p.a2, b: p.b2, value: D2 });
    }
    var D3custom = null;
    // ── atypický tvar (odemčené modelování): náhradní průměr z plochy polygonu (čl. 3.3.1, vztah 3-7)
    if (p.custom && p.custom.rings) {
      var rings = p.custom.rings, need = p.system === 'KKK' ? 3 : 2;
      if (rings.length !== need) throw err('Atypický zemnič: počet obvodů neodpovídá zvolenému typu.');
      var base = pole ? { r0: p.Dbase / 2 } : { a0: p.a0 > 0 ? p.a0 : p.a1 - 2, b0: p.b0 > 0 ? p.b0 : p.b1 - 2 };
      var Ds = [], prevS = 0, NORM = pole ? [1, 3, 5] : [1, 2];
      steps = steps.filter(function (s0) { return s0.key !== 'D1' && s0.key !== 'D2'; });
      rings.forEach(function (pts, i) {
        if (!pts || pts.length < 3) throw err('Atypický zemnič: obvod ' + (i + 1) + ' musí mít alespoň 3 body.');
        var S = q(polyArea(pts));
        if (!(S > 0)) throw err('Atypický zemnič: obvod ' + (i + 1) + ' nemá plochu.');
        if (S <= prevS) throw err('Atypický zemnič: ' + (i + 1) + '. obvod musí obepínat ' + i + '. obvod (větší plocha).');
        if (!pointInPoly(0, 0, pts)) throw err('Atypický zemnič: ' + (i + 1) + '. obvod musí obepínat stavbu.');
        prevS = S;
        var D = q(Math.sqrt(4 * S / PI));
        Ds.push(D);
        var clr = minClearance(pts, base);
        steps.push({ key: 'D' + (i + 1), eq: '3-7', custom: true, S: S, n: pts.length, perimeter: polyPerimeter(pts), clearance: clr, value: D });
        if (clr < NORM[i] - 0.05) {
          warnings.push('Atypický zemnič: ' + (i + 1) + '. obvod je místy jen ' + fmt(clr) + ' m od ' + (pole ? 'paty' : 'půdorysu') +
            ' (TST 0017 předpokládá ' + fmt(NORM[i], 0) + ' m) – ověřte dotyková a kroková napětí.');
        }
      });
      D1 = Ds[0]; D2 = Ds[1]; if (Ds[2]) D3custom = Ds[2];
      geo.custom = rings.map(function (r) { return r.map(function (pt) { return [pt[0], pt[1]]; }); });
      warnings.push('Atypický tvar zemniče: náhradní průměr z plochy obvodu dle PNE 33 0000-4 čl. 3.3.1 (3-7), η_OO pro nekruhové obvody 0,69 (tab. 3.5).');
    }
    if (D3custom) geo.D3 = D3custom;
    geo.D1 = D1; geo.D2 = D2;

    var R1 = q(Rring(rho, D1, Z[0]));
    var R2 = q(Rring(rho, D2, Z[1]));
    steps.push({ key: 'R1', eq: '3-4', rho: rho, D: D1, z: Z[0], d: CONFIG.D_STRIP, value: R1 });
    steps.push({ key: 'R2', eq: '3-4', rho: rho, D: D2, z: Z[1], d: CONFIG.D_STRIP, value: R2 });

    var etaOO = pole && !geo.custom ? CONFIG.ETA_OO.circle : CONFIG.ETA_OO.nonCircle;
    var ROO = q(parallel(R1, R2) / etaOO);
    steps.push({ key: 'ROO', eq: '3-12', table: '3.5', R1: R1, R2: R2, eta: etaOO, circle: pole && !geo.custom, value: ROO });
    var R = ROO;

    if (p.system === 'KKK') {
      var R3 = q(Rring(rho, geo.D3, Z[2]));
      steps.push({ key: 'R3', eq: '3-4', rho: rho, D: geo.D3, z: Z[2], d: CONFIG.D_STRIP, value: R3 });
      R = q(parallel(ROO, R3) / CONFIG.ETA_OOO);
      steps.push({ key: 'ROOO', eq: '3-13', clause: '3.4.4', R1: ROO, R2: R3, eta: CONFIG.ETA_OOO, value: R });
    }

    if (p.system === 'KKP') {
      var n = p.nStrips | 0, maxN = pole ? 1 : 2;
      if (n < 1 || n > maxN) {
        throw err(pole ? 'U sloupové stavby je povolen 1 pásek.'
          : 'Povoleny jsou 1–2 pásky (tab. 3.6 neuvádí η_OP pro 3 a 4 pásky).');
      }
      if (!(p.Lp > 0)) throw err('Zadejte délku pásku.');
      var Rp = q(Rstrip(rho, p.Lp, Z[0]));
      steps.push({ key: 'Rp', eq: '3-3', rho: rho, L: p.Lp, z: Z[0], d: CONFIG.D_STRIP, value: Rp });
      var etaPn = CONFIG.ETA_PN[n];
      var Rpn = n > 1 ? q(Rp / n / etaPn) : Rp;
      if (n > 1) steps.push({ key: 'Rpn', eq: '3-9', table: '3.4', Rp: Rp, n: n, eta: etaPn, value: Rpn });
      var etaOP = CONFIG.ETA_OP[n];
      R = q(parallel(ROO, Rpn) / etaOP);
      steps.push({ key: 'ROP', eq: '3-14', table: '3.6', R1: ROO, R2: Rpn, n: n, eta: etaOP, value: R });
      geo.nStrips = n; geo.Lp = p.Lp;
      if (pole) warnings.push('Doplnění ekvipotenciálních kruhů páskem je u sloupových / stožárových stanic dovoleno jen za podmínek ČEZd TST 0017 čl. 3.2.6.2 a 3.3.6.2 (nelze dosáhnout požadovaného odporu třemi kruhy, příp. s tyčemi, nebo prostorové omezení).');
    }

    if (p.system === 'KKT') {
      var nr = p.nRods | 0;
      if (!CONFIG.ETA_OT[nr]) throw err('Počet tyčí musí být 4 nebo 8–10 (tab. 3.7 jiné počty neuvádí).');
      var Rt = q(Rrod(rho));
      steps.push({ key: 'Rt', eq: '3-5', rho: rho, L: CONFIG.ROD_L, d: CONFIG.ROD_D, value: Rt });
      var Rad = D2 / 2;
      var a = q(rodSpacing(Rad, nr)), aL = q(a / CONFIG.ROD_L);
      var et, manual = false;
      if (p.etaTnOverride > 0 && p.etaTnOverride <= 1) {
        et = p.etaTnOverride; manual = true;
      } else {
        var r = etaTn(nr, aL); et = q(r.value); // odečet z grafu na 0,01
        r.warnings.forEach(function (w) { warnings.push(w); });
      }
      steps.push({ key: 'a', eq: '3-11', Rad: Rad, n: nr, value: a, aL: aL });
      var Rtn = q(Rt / nr / et);
      steps.push({ key: 'Rtn', eq: '3-10', Rt: Rt, n: nr, eta: et, manual: manual, aL: aL, value: Rtn });
      var etaOT = CONFIG.ETA_OT[nr];
      R = q(parallel(ROO, Rtn) / etaOT);
      steps.push({ key: 'ROT', eq: '3-15', table: '3.7', R1: ROO, R2: Rtn, n: nr, eta: etaOT, value: R });
      geo.nRods = nr; geo.rodSpacing = a;
    }

    return { R: R, steps: steps, warnings: warnings, geometry: geo, building: b, system: sys };
  }

  // ---------------------------------------------------------------------------
  // VÝKOPY A OBNOVA VEGETACE
  // ---------------------------------------------------------------------------
  // Šířka výkopu 0,35 m; obnova vegetace = nad výkopem (L × 0,35) + mimo výkop
  // o šířce z + 0,35 + 0,60 m (deponie zeminy + pracovní pruh). Propojení obvodů na
  // 4 místech dle TST 0017 kap. 3.2.6.2 (obr. č. 6). Tyče se zarážejí ze dna výkopu
  // vnějšího obvodu – samostatný výkop nemají. Křížení výkopů se neodečítá.
  // KIOSK_OFFSET1: 1. obvod je 1 m od půdorysu (TST 0017 kap. 3.3.6.2, PNE 33 0000-4 kap. 7.1).
  // Kruhy u sloupu: vlevo a vpravo je propojení celé (pata → vnější kruh), nahoře a dole
  // jen mezi kruhy → přívod od paty k 1. kruhu jen 2×, propojení kruhů 4×.
  CONFIG.TRENCH = { WIDTH: 0.35, EXTRA: 0.60, N_CONNECT: 4, N_CONNECT_POLE_INNER: 2, KIOSK_OFFSET1: 1.0 };

  function trenches(geo, systemKey) {
    var T = CONFIG.TRENCH, Z = CONFIG.Z, seg = [];
    var pole = geo.shape === 'pole';
    function add(label, L, z) { seg.push({ label: label, L: L, z: z }); }
    if (geo.custom) {
      geo.custom.forEach(function (pts, i) { add((i + 1) + '. obvod – atypický (' + pts.length + ' bodů)', polyPerimeter(pts), Z[i]); });
      var rr = geo.custom.map(function (pts) { return Math.sqrt(polyArea(pts) / PI); });
      var inner = pole ? geo.Dbase / 2 : Math.sqrt(((geo.a1 - 2) * (geo.b1 - 2)) / PI);
      var nIn = pole ? T.N_CONNECT_POLE_INNER : T.N_CONNECT;
      add('Přívod → 1. obvod (' + nIn + '×' + (pole ? ' vlevo a vpravo' : '') + ', odhad)', nIn * Math.max(rr[0] - inner, 0.5), Z[0]);
      for (var ci = 1; ci < rr.length; ci++) add('Propojení ' + ci + '.–' + (ci + 1) + '. obvod (' + T.N_CONNECT + '×, odhad)', T.N_CONNECT * Math.max(rr[ci] - rr[ci - 1], 0.5), Z[ci]);
    } else if (pole) {
      add('1. kruh D = ' + fmt(geo.D1) + ' m', PI * geo.D1, Z[0]);
      add('2. kruh D = ' + fmt(geo.D2) + ' m', PI * geo.D2, Z[1]);
      if (systemKey === 'KKK') add('3. kruh D = ' + fmt(geo.D3) + ' m', PI * geo.D3, Z[2]);
      add('Přívod pata → 1. kruh (' + T.N_CONNECT_POLE_INNER + '× vlevo a vpravo)', T.N_CONNECT_POLE_INNER * (geo.D1 - geo.Dbase) / 2, Z[0]);
      add('Propojení 1.–2. kruh (' + T.N_CONNECT + '×)', T.N_CONNECT * (geo.D2 - geo.D1) / 2, Z[1]);
      if (systemKey === 'KKK') add('Propojení 2.–3. kruh (' + T.N_CONNECT + '×)', T.N_CONNECT * (geo.D3 - geo.D2) / 2, Z[2]);
    } else {
      add('1. obvod ' + fmt(geo.a1) + ' × ' + fmt(geo.b1) + ' m', 2 * (geo.a1 + geo.b1), Z[0]);
      add('2. obvod ' + fmt(geo.a2) + ' × ' + fmt(geo.b2) + ' m', 2 * (geo.a2 + geo.b2), Z[1]);
      var gap = ((geo.a2 - geo.a1) + (geo.b2 - geo.b1)) / 4; // průměrný odstup obvodů
      add('Přívod půdorys → 1. obvod (' + T.N_CONNECT + '×)', T.N_CONNECT * T.KIOSK_OFFSET1, Z[0]);
      add('Propojení 1.–2. obvod (' + T.N_CONNECT + '×)', T.N_CONNECT * gap, Z[1]);
    }
    if (systemKey === 'KKP') {
      add('Výběhový pásek ' + (geo.nStrips > 1 ? geo.nStrips + ' × ' : '') + fmt(geo.Lp) + ' m',
        geo.nStrips * geo.Lp, Z[0]);
    }
    var tot = { L: 0, above: 0, outside: 0, area: 0 };
    seg.forEach(function (s) {
      s.wOutside = s.z + T.WIDTH + T.EXTRA;
      s.above = s.L * T.WIDTH;
      s.outside = s.L * s.wOutside;
      s.area = s.above + s.outside;
      tot.L += s.L; tot.above += s.above; tot.outside += s.outside; tot.area += s.area;
    });
    return { segments: seg, total: tot, width: T.WIDTH, extra: T.EXTRA, nRods: geo.nRods || 0 };
  }

  // ---------------------------------------------------------------------------
  // POSOUZENÍ
  // ---------------------------------------------------------------------------
  /**
   * p = { R, building, system, UvTp (75|150, výchozí 75; u ÚS vždy 25), IE (≥ 30 A, výchozí 30), strict (1,5·U_vTp) }
   */
  /** U_vTp pro odlehlé místo z rezistivity povrchové vrstvy ρ_S – PNE 33 3301-1 ed.2 vzorec (1) */
  function uvtpRemote(rhoS) {
    if (!(rhoS > 0)) throw err('Pro odlehlé místo zadejte rezistivitu povrchové vrstvy ρ_S.');
    var c = CONFIG.US_REMOTE, Ra = c.RF1 + c.kRF2 * rhoS;
    return { UvTp: r1(c.UTp * (1 + Ra / c.ZT)), Ra: Ra, RF2: c.kRF2 * rhoS, rhoS: rhoS, UTp: c.UTp, ZT: c.ZT, RF1: c.RF1 };
  }
  /** ÚS: U_vTp podle prostředí A / B / C */
  function usUvtp(env, rhoS) {
    var e = CONFIG.US_ENV[env];
    if (!e) throw err('Zvolte prostředí úsekového spínače (A, B nebo C).');
    if (env === 'C') { var r = uvtpRemote(rhoS); r.env = 'C'; return r; }
    return { env: env, UvTp: e.UvTp };
  }
  /** k_ρ1 – korekce na nehomogenitu půdy (PNE 33 3301-1 ed.2 vzorce (16), (17)) */
  function kRho1(rho1, rho3) {
    return rho3 > 0 && rho1 > rho3 ? r2(1.7 - 0.7 * rho3 / rho1) : 1;
  }

  function assess(p) {
    var b = BUILDINGS[p.building], sys = SYSTEMS[p.system];
    var UvTp = p.UvTp == null || isNaN(p.UvTp) ? 75 : p.UvTp;
    var env = null;
    if (b && b.us) { env = usUvtp(p.usEnv || 'B', p.rhoS); UvTp = env.UvTp; }
    var IE = p.IE == null || isNaN(p.IE) ? CONFIG.IE_MIN : p.IE;
    if (!(IE >= CONFIG.IE_MIN)) throw err('Zemní proud I_E nesmí být nižší než ' + CONFIG.IE_MIN + ' A.');
    if (!(b && b.us) && CONFIG.U_VTP_OPTIONS.indexOf(UvTp) < 0) throw err('U_vTp musí být 75 V nebo 150 V.');
    var out = { checks: [] };
    var f = p.strict ? CONFIG.RTMAX_FACTOR_STRICT : CONFIG.RTMAX_FACTOR;
    var RtMax = f * UvTp / IE;
    if (!(b && b.us)) out.checks.push({ // R_tMAX (PNE 33 3301-1) jen pro DTS; ÚS viz níže
      key: 'rtmax', label: 'R ≤ R_tMAX = ' + f + ' · U_vTp / I_RES',
      clause: 'PNE 33 3301-1 ed.2 čl. 5.1, vzorec (3), tab. 5.1' + (p.strict ? '; přísnější podmínka čl. 5.1.1 (4) – stožárová stavba (příhradový / hraněný stožár) a ρ_vyp < 50 Ωm' : ''),
      factor: f, UvTp: UvTp, IE: IE, max: RtMax, R: p.R, ok: p.R <= RtMax
    });
    if (b && b.us) {
      var k = CONFIG.K_US[sys.kUS];
      var REmax = k * UvTp / IE;
      var nRings = sys.kUS === 'threeRings' ? 3 : 2;
      var envDef = CONFIG.US_ENV[env.env];
      out.env = env;
      out.checks.push({
        key: 'us', label: 'R_E ≤ k · U_vTp / I_E', clause: 'PNE 33 0000-1 čl. 3.4.3.1.2 c); TST 0017 kap. 3.2.6.2',
        uvtpClause: envDef.clause, env: env, nRings: nRings,
        k: k, UvTp: UvTp, IE: IE, max: r2(REmax), R: p.R, ok: p.R <= REmax
      });
      // předpokládané dotykové napětí U_vT (PNE 33 3301-1 ed.2 čl. 7.2.2, vzorce (18)/(19))
      if (p.rho1 > 0) {
        var kkr = CONFIG.K_KR[nRings], krho = kRho1(p.rho1, p.rho3);
        var ratio = p.Rkr > 0 && sys.kUS === 'twoRings' && p.system !== 'KK' ? r2(p.R / p.Rkr) : 1;
        var UvT = r1(kkr * krho * p.rho1 * IE * ratio);
        out.checks.push({
          key: 'uvt', label: 'U_vT < U_vTp', eq: ratio !== 1 ? '19' : '18',
          clause: 'PNE 33 3301-1 ed.2 čl. 7.2.2, vzorec (' + (ratio !== 1 ? '19' : '18') + '), tab. 7.2; kap. 8',
          kkr: kkr, krho: krho, rho1: p.rho1, rho3: p.rho3 > 0 ? p.rho3 : null, IE: IE, ratio: ratio, R: p.R, Rkr: p.Rkr,
          nRings: nRings, UvT: UvT, UvTp: UvTp, rho1max: Math.round(UvTp / (kkr * IE)), ok: UvT < UvTp
        });
      }
      if (nRings === 2 && !out.checks.every(function (c) { return c.ok; })) out.hint3 = true;
    }
    out.ok = out.checks.every(function (c) { return c.ok; });
    return out;
  }

  // ---------------------------------------------------------------------------
  // CELÝ VÝPOČET
  // ---------------------------------------------------------------------------
  /**
   * input = { date:'YYYY-MM-DD', condition:'sucho'|'dest', applySeasonal:bool,
   *           rhoMode:'A'|'B', measA:[{spacing,value}], measB:[{value,excluded}],
   *           building, system, Dbase, a1,b1,a2,b2, nStrips, Lp, nRods, etaTnOverride,
   *           UvTp, IE, strict }
   */
  function computeAll(input) {
    var month = input.date ? parseInt(String(input.date).slice(5, 7), 10) : (new Date().getMonth() + 1);
    var ropt = { applySeasonal: !!input.applySeasonal, month: month, condition: input.condition };
    var res = input.rhoMode === 'M' ? resistivityMeasured(input.rhoMeasured, ropt)
      : input.rhoMode === 'B' ? resistivityB(input.measB, ropt) : resistivityA(input.measA, ropt);
    var e = computeEarthing(Object.assign({}, input, { rho: input.exact ? res.rhoVyp : r1(res.rhoVyp) }));
    var warnings = res.warnings.slice().concat(e.warnings);
    if (SYSTEMS[input.system].rods && input.rhoMode === 'B') {
      warnings.push('Při návrhu s tyčemi je povinné měření s rozestupy 1, 3 a 5 m (PNE 33 0000-4 čl. 3.2.1).');
    }
    if (SYSTEMS[input.system].rods && res.model === 'LoH') {
      warnings.push('Zvolen zemnič s tyčemi při modelu půdy LoH – tyče nejsou doporučeny.');
    }
    if (res.rhoVyp > CONFIG.RHO_DIFFICULT) {
      warnings.push('ρ_vyp > ' + CONFIG.RHO_DIFFICULT + ' Ωm – ztížené půdní podmínky (PNE 33 0000-1 čl. 3.4.3.1.3; TST 0017 kap. 3.3.6.2: uzemnění se navrhuje v PD).');
    }
    // Přísnější podmínka 1,5·U_vTp (PNE 33 3301-1 ed.2 čl. 5.1.1) se použije automaticky:
    // stožárová stavba (příhradový / hraněný stožár) a zároveň ρ_vyp < 50 Ωm.
    var strict = BUILDINGS[input.building].tower === true && r1(res.rhoVyp) < CONFIG.RHO_LOW_STRICT;
    var rkrStep = e.steps.filter(function (s0) { return s0.key === 'ROOO' || s0.key === 'ROO'; });
    var rho1 = input.rhoMode === 'M' ? input.rhoMeasured : undefined; // naměřená ρ (bez K) – PNE 33 3301-1 čl. 7.2.2
    var a = assess({ R: e.R, building: input.building, system: input.system, UvTp: input.UvTp, IE: input.IE, strict: strict,
      usEnv: input.usEnv, rhoS: input.rhoS > 0 ? input.rhoS : rho1, rho1: rho1, rho3: input.rho3,
      Rkr: rkrStep.length ? rkrStep[rkrStep.length - 1].value : undefined });
    // ÚS – doplnění kruhů dalšími prvky (jen upozornění při modelování, do protokolu se nedává)
    if (BUILDINGS[input.building].us && input.system === 'KKP') {
      warnings.push('Úsekový spínač s páskem: doplnění ekvipotenciálních kruhů zemnicím paprskem se obecně nedoporučuje – připouští se jen, když požadovanou hodnotu nesplní tři kruhy (příp. s tyčemi), nebo když tři kruhy nelze z prostorových důvodů instalovat; pásek nesmí zavléct potenciál k cizím vodivým prvkům (ČEZd TST 0017 kap. 3.2.6.2; PNE 33 3301-1 ed.2 čl. 7.2.2). Zdůvodni v PD.');
    }
    if (BUILDINGS[input.building].us && input.system === 'KKT') {
      warnings.push('Úsekový spínač s tyčemi: přednostně se použijí tři kruhy (PNE 33 3301-1 ed.2 čl. 7.2.2). Tyče snižují odpor hlavně tehdy, když zasáhnou do vrstvy půdy s nižší rezistivitou (PNE 33 3301-1 ed.2 čl. 7.2.3).');
    }
    var tr = trenches(e.geometry, input.system);
    return { resistivity: res, earthing: e, assessment: a, trenches: tr, warnings: warnings, month: month };
  }

  return {
    CONFIG: CONFIG, BUILDINGS: BUILDINGS, SYSTEMS: SYSTEMS,
    fmt: fmt, parallel: parallel, r1: r1, r2: r2, seasonalK: seasonalK, harmonicMean: harmonicMean,
    resistivityA: resistivityA, resistivityB: resistivityB, resistivityMeasured: resistivityMeasured,
    Rstrip: Rstrip, Rring: Rring, Rrod: Rrod, Deq: Deq, rodSpacing: rodSpacing, etaTn: etaTn,
    poleGeometry: poleGeometry, poleInfo: poleInfo, kioskFromFootprint: kioskFromFootprint,
    polyArea: polyArea, polyPerimeter: polyPerimeter, pointInPoly: pointInPoly, minClearance: minClearance,
    computeEarthing: computeEarthing, assess: assess, uvtpRemote: uvtpRemote, usUvtp: usUvtp, kRho1: kRho1, trenches: trenches, computeAll: computeAll
  };
});
