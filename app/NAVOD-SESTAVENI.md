# Kalkulačka uzemnění – sestavení aplikací

Jediný zdroj kódu je složka `../kalkulacka` (web). `npm run sync` ji zkopíruje do `www/`,
odkud ji berou obě aplikace. Oprava v kalkulačce = nové sestavení, nic se nepíše dvakrát.

## Windows (Electron)
    npm install
    npm start            # spustí aplikaci pro vyzkoušení
    npm run build:win    # dist/Kalkulacka-uzemneni-<verze>.exe (portable) + .zip
Ikona a údaje o verzi se do .exe zapisují skriptem `scripts/after-pack.js` (bez Wine).
Instalátor NSIS lze zapnout v package.json (target "nsis") – na Windows se sestaví bez potíží.

## Android (Capacitor)
Potřeba: JDK 21, Android SDK (platform 35, build-tools 35).
    npm run cap:sync
    cd android
    ./gradlew assembleRelease     # app/build/outputs/apk/release/app-release.apk
Pokud Maven Central vrací chybu 429: `./gradlew --init-script ../scripts/maven-mirror.gradle assembleRelease`.

### Podpisový klíč – DŮLEŽITÉ
`android/uzemneni-release.jks` + `android/keystore.properties` (heslo) jsou podpisový klíč aplikace.
Každá další verze musí být podepsaná STEJNÝM klíčem, jinak ji Android nenainstaluje přes starou
(nutno odinstalovat). Klíč uschovejte, nedávejte do veřejného repozitáře (je v .gitignore).

## Verze
Při nové verzi zvyšte `version` v package.json a `versionCode`/`versionName` v android/app/build.gradle.
