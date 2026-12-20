# RekenRace

Een 3D-rekenspel in de browser. Rijd over de snelweg, ontwijk verkeer en los elke 15 seconden een som op.

Live: [https://bsteverink.github.io/race-calculus/](https://bsteverink.github.io/race-calculus/)

## Auto's

1. Bugatti
2. Ferrari
3. Lamborghini
4. Formule 1
5. Boaz Auto
6. Sepp Motor

Alle auto's zijn vanaf het begin beschikbaar.

## Spelen

```bash
npm install
npm run dev
```

Open daarna het adres dat Vite toont. Standaard is dat [http://localhost:5173/](http://localhost:5173/).

- Sturen: pijltjes of A/D
- Gas: pijl omhoog of W
- Remmen: pijl omlaag of S
- Som: typ het antwoord. Een goed antwoord wordt meteen goedgekeurd. Een fout antwoord bevestig je met Enter of Check.
- iPad: gebruik de knoppen op het scherm
- Escape of Garage: terug naar de autokeuze
- Tablet: zet RekenRace op het beginscherm, dan start hij als app zonder browserbalk

Bots je, dan begin je de rit opnieuw. Ga je langzamer dan 82 km/u, dan ontploft de snelheidsbom. Rijd je harder dan 120 km/u, dan komt er één politieauto achter je aan. Na een som is de politie weer weg. Een rit duurt 120 seconden.

Onderweg liggen rijen gouden munten in de rijbanen. Rijd erdoorheen om ze op te pakken; de teller staat in de HUD en aan het eind van de rit. Elke rit valt in de ochtend, de middag of de avond. 's Avonds gaat de zon onder en heeft je auto koplampen. Als je remt, gaan je remlichten fel branden en zie je een rode gloed achter je auto.

## Installeren op een tablet

RekenRace is een installeerbare webapp. Na installatie staat hij als icoon op het beginscherm en opent hij fullscreen.

Op een iPad, in Safari:

1. Open [https://bsteverink.github.io/race-calculus/](https://bsteverink.github.io/race-calculus/)
2. Tik op Deel
3. Tik op Zet op beginscherm
4. Tik op Voeg toe

Op een Android-tablet, in Chrome:

1. Open dezelfde link
2. Tik op Installeren als de site die knop toont
3. Of open het browsermenu en kies App installeren of Toevoegen aan startscherm

Gebruik de live HTTPS-site of `localhost`. Installeren werkt niet vanaf een gewoon bestand op de tablet.

## Voor developers

### Eisen

- Node.js 22 of nieuwer
- npm

### Scripts

| Commando | Wat het doet |
|---|---|
| `npm run dev` | Start de Vite-devserver op poort 5173 |
| `npm run build` | Bouwt een gewone productiebuild naar `dist` |
| `npm run preview` | Serveert de `dist`-build lokaal |
| `npm run build:pages` | Bouwt de GitHub Pages-site naar `pages-dist` |
| `npm run preview:pages` | Serveert `pages-dist` lokaal |
| `npm run deploy:pages` | Bouwt `pages-dist` en pusht die naar `gh-pages` |

`pages-dist` en `dist` staan in `.gitignore`. Commit die mappen niet.

### Projectstructuur

```text
index.html              Schermen, HUD en touchknoppen
src/main.js             Start het spel
src/game.js             Spelloop, HUD, politie, sommen en botsingen
src/cars.js             Autolijst, GLB-laden, Boaz Auto en Sepp Motor
src/world.js            Weg, lucht, bomen en omgeving
src/math.js             Sommen: tafels, plus en min
src/audio.js            Motor, piepjes en opgenomen geluiden
src/style.css           Layout voor desktop en iPad
public/models/          GLB-modellen voor verkeer en de meeste auto's
public/sounds/          Opgenomen geluidsfragmenten
public/manifest.json    Webapp-manifest voor installatie op tablets
public/sw.js            Service worker voor installatie en cache
public/icons/           App-iconen voor iPad, Android en favicon
src/pwa.js              Service worker registreren en installatiehint
src/gpu-fixes.js        Omzeilingen voor GPU's die het beeld verkeerd tekenen
src/coins.js            Munten op de weg
scripts/build-pages.mjs Pages-build met relatieve paden
scripts/deploy-pages.mjs Build plus push naar gh-pages
```

Vite serveert bestanden uit `public/` vanaf de site-root. Gebruik in code altijd `import.meta.env.BASE_URL`, zodat dezelfde paden lokaal en op GitHub Pages werken.

### Spelregels in code

De belangrijkste constanten staan bovenaan `src/game.js`:

- `MIN_SPEED`: 82 km/u, daaronder start de snelheidsbom
- `POLICE_SPEED`: 120 km/u, daarboven verschijnt de politie
- `MATH_EVERY`: 15 seconden tussen sommen
- `STAGE_SECONDS`: 120 seconden per rit
- `ANSWER_START`: 7 seconden voor de eerste som, daarna steeds een halve seconde minder tot minimaal 2,5 seconde

Het dagdeel wordt per rit willekeurig gekozen uit `TIMES_OF_DAY` in `src/world.js`. Met `?dagdeel=ochtend`, `?dagdeel=middag` of `?dagdeel=avond` zet je het vast. Remlichten staan in `addBrakeLights` en `setBrakeLights` in `src/cars.js`.

Voortgang staat in `localStorage` onder `rekenrace-progress`. De score wordt bewaard. Alle auto's blijven ontgrendeld.

### Geluid

De opgenomen fragmenten staan in `public/sounds/`:

- `crash-botsing.m4a`: botsing of politie-inhaalactie
- `snelheidsbom.m4a`: te langzaam, snelheidsbom
- `politieachtervolging.m4a`: politieachtervolging
- `crash.m4a`: origineel bestand waaruit de crash en de snelheidsbom zijn geknipt

Gebruik M4A/AAC, MP3 of WAV. Elk fragment speelt één keer per gebeurtenis. De samples gaan door een subtiel megafoonfilter in `src/audio.js`. De motor blijft een gegenereerd geluid.

### 3D-modellen

De GLB-auto's komen uit de CC0-packs Car Park and Road Vehicle Fleet en Vehicle Collection HD van 3DAssets.dev. Boaz Auto en Sepp Motor worden in `src/cars.js` zelf opgebouwd.

Nieuwe GLB-bestanden horen in `public/models/`. Koppel ze daarna in `MODEL_FILES` en, als het een speelbare auto is, in `CARS`.

### GPU-omzeilingen

Samsung Xclipse-GPU's (gezien op een Xclipse 940) tekenen alles zwart wat door de lucht als omgevingslicht wordt belicht. `src/gpu-fixes.js` zet het omgevingslicht op die GPU's uit en maakt de gewone lampen feller. Een kleine offscreen-test herkende het probleem niet, daarom gaat de herkenning op GPU-naam.

- `?debug` toont de GPU en of het omgevingslicht aan staat
- `?omgeving=aan` of `?omgeving=uit` forceert omgevingslicht

### GitHub Pages

De live site komt uit branch `gh-pages`, map `/`.

Lokaal bouwen en controleren:

```bash
npm install
npm run build:pages
npm run preview:pages
```

Publiceren naar de live site:

1. Commit en push de broncode naar `main`.
2. Werk daarna `gh-pages` bij met de nieuwe `pages-dist`.

`npm run deploy:pages` clonet de bestaande `gh-pages`, vervangt de inhoud door `pages-dist`, commit en pusht zonder force. Bestaat `gh-pages` nog niet, dan maakt het script de branch aan.

De workflow in `.github/workflows/pages.yml` start bij een push naar `main`. Die Actions-deploy gebruikt de `github-pages` environment. Op dit account mag `main` daar nu niet deployen. Zolang dat zo blijft, is `gh-pages` de werkende route.

Zet GitHub Pages op branch `gh-pages` en map `/`.

## Voor agents

Zie [AGENTS.md](AGENTS.md) voor instructies voor coding agents.
