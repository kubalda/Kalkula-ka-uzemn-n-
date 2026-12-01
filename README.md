# Kalkulačka uzemnění DTS / ÚS – SB projekt

Výpočet uzemnění distribučních trafostanic a úsekových spínačů podle **PNE 33 0000-4 ed.6**,
**PNE 33 0000-1 ed.7**, **PNE 33 3301-1 ed.2** a **ČEZd TST 0017r00**. Aplikace pro Windows a Android,
běží offline, protokol A4 k tisku / PDF.

## Struktura
| složka | obsah |
|---|---|
| `web/` | celá kalkulačka (jediný zdroj kódu pro všechny platformy) + testy |
| `web/calc-core.js` | výpočetní jádro (vzorce 3-1 … 3-15, tabulky, posouzení) |
| `web/update.json`, `web/version.js` | manifest aktualizací (verze + SHA-256 souborů) – generuje se |
| `app/` | obal aplikace: Electron (Windows) a Capacitor (Android) |
| `scripts/build-preview.js` | náhled pro claude.ai |

## Jak vydat opravu (aplikace se aktualizují samy)
1. Upravit soubory ve `web/`.
2. Zvýšit `version` ve `web/package.json` (např. 2.0.0 → 2.0.1).
3. `cd web && npm run manifest && npm test`
4. Commit a push do větve `main`.

Nainstalované aplikace si při dalším spuštění s internetem stáhnou novou verzi z
`https://raw.githubusercontent.com/kubalda/Kalkula-ka-uzemn-n-/main/web/`, ověří každý soubor
(SHA-256) a nabídnou „Načíst teď“. Když nová verze nenaběhne do 20 s, aplikace se sama vrátí
k poslední funkční. Změna nativní části (ikona, pluginy) → zvýšit `MIN_SHELL` a vydat nový instalátor.

## Testy
    cd web
    npm test            # výpočty: příklady a tabulky norem, manifest
    npm run test:e2e    # prohlížeč: scénáře + všech 19 kombinací stavba × zemnič (Playwright)
    cd ../app
    xvfb-run -a node scripts/test-update.js   # aktualizace Electron aplikace

## Sestavení aplikací
Viz `app/NAVOD-SESTAVENI.md`. Podpisový klíč Androidu (`app/android/*.jks`, `keystore.properties`)
**není v repozitáři** – uschovává ho vlastník; bez něj nelze vydat aktualizaci APK přes starou verzi.
