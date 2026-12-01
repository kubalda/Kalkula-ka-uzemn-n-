# Kalkulačka uzemnění DTS/ÚS – verze 2

## Soubory
- `calc-core.js` – výpočetní jádro bez DOM (prohlížeč i Node), všechny konstanty v `CONFIG`
- `app.js`, `index.html`, `styles.css` – formulář a protokol
- `vendor/` – KaTeX 0.16.11 a písmo Inter lokálně (běh offline, jen relativní cesty)
- `test/calc-core.test.js` – akceptační testy (`npm test`)
- `test/e2e-browser.js` – test v prohlížeči bez internetu (`npm run test:e2e`, vyžaduje Playwright)

## Změny oproti v1
- η_OO pro nekruhové obvody (kiosk) 0,69 místo 0,77 (tab. 3.5)
- Kiosk: rozměry obvodů a×b → náhradní průměr (3-7) místo zadávání D; volitelně dopočet z půdorysu
- Sloup: pole „Průměr paty sloupu / základu“, D₁ = D + 2, D₂ = D₁ + 4, D₃ = D₂ + 4
- Rezistivita: režim 1/3/5 m (harmonický průměr 3-1, Δρ15 3-2, model HoL/LoH/homogenní, neprůkazné měření)
  a režim 1 m z kolmých směrů (aritmetický průměr s vyloučením extrémů)
- Koeficient K jen na ρ1m, volitelný; červen (déšť) opraven na 1,9 podle obr. č. 2; model půdy z hodnot bez K
- η_tn z digitalizovaného grafu P1 (dříve pevně 0,72 / 0,70), s možností ručního přepsání
- η_OT jen pro 4 nebo 8–10 tyčí, η_OP jen 1–2 pásky (jiné počty norma neuvádí)
- Pásky: 2 pásky přes (3-9) s η_pn 0,96 (dříve se počítal jen 1 pásek)
- ÚS: R_E ≤ k·U_vTp/I_E (k 5 / 7,5; U_vTp 75/150 V; I_E ≥ 30 A)
- Limit R podle PNE 33 3301-1 ed.2 čl. 5.1, vzorec (3): R_tMAX = 2·U_vTp/I_RES (DTS 75 V / 30 A → 5 Ω), U_vTp a I editovatelné;
  u stožárů volitelně přísnější 1,5·U_vTp (čl. 5.1.1)
- Logo SB projekt v hlavičce formuláře i protokolu
- Opravené citace vzorců (3-3, 3-5, 3-9 … 3-15) a tabulek
- Protokol: rezistivita a model půdy, použité normy, SVG schéma v měřítku, délky výkopů a plochy vegetace, upozornění
- Mezivýsledky zaokrouhleny na 0,01 Ω (ρ_vyp na 0,1) jako v ruční metodice normy – čísla ve vzorcích sedí
- Bez CDN (KaTeX, Inter lokálně)

## Otevřené body
1. ~~Zdroj limitu 5 Ω~~ – vyřešeno: PNE 33 3301-1 ed.2 čl. 5.1, tab. 5.1
2. Tabulka K – ověřena proti obr. č. 2, upraven červen (déšť) na 1,9; ostatní v toleranci ±0,05
3. Graf P1 – digitalizován z vektorového PDF (±0,003), body zadání sedí
4. Regresní testy z protokolů TS_CR_0473, TS_SY_1412, ÚS_SY_1194 – doplnit po dodání PDF
5. ~~Výkopy~~ – potvrzeno uživatelem
