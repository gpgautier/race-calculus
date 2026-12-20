# Instructies voor agents

RekenRace is een klein Vite-spel met Three.js. Houd wijzigingen klein, in het Nederlands voor spelersteksten, en passend bij de bestaande bestanden.

## Eerst lezen

1. `README.md` voor spelen, scripts, assets en Pages.
2. `src/game.js` voor de spelloop en spelregels.
3. Het bestand dat je echt moet aanpassen.

## Stack

- Vanilla JavaScript, geen framework
- Vite
- Three.js
- Statische assets in `public/`

Voeg geen extra libraries, bundlers of frameworks toe tenzij de gebruiker daarom vraagt.

## Bestanden

- `src/game.js`: state, HUD, politie, sommen, botsingen
- `src/cars.js`: `CARS`, GLB-laden, Boaz Auto, Sepp Motor, remlichten
- `src/coins.js`: munten op de weg
- `src/world.js`: weg, omgeving en dagdelen
- `src/math.js`: sommen
- `src/audio.js`: motor, feedbackpiepjes, samples
- `src/gpu-fixes.js`: omgevingslicht uit op GPU's die het zwart tekenen
- `src/style.css` en `index.html`: UI
- `src/pwa.js`, `public/manifest.json`, `public/sw.js`, `public/icons/`: installeerbare webapp
- `scripts/`: Pages-build en deploy

Pas `pages-dist/` niet met de hand aan. Die map is gegenereerd.

## Spelregels die je moet bewaren

Tenzij de gebruiker iets anders vraagt:

- Eén politieauto, alleen boven 120 km/u
- Politie verdwijnt na een som en als de snelheid weer 120 of lager is
- Snelheidsbom onder 82 km/u
- Som elke 15 seconden
- Rit van 120 seconden
- Alle auto's zijn beschikbaar
- Een goed antwoord wordt meteen goedgekeurd
- Geluidsfragmenten spelen één keer per gebeurtenis
- Samples gebruiken het megafoonfilter in `src/audio.js`

## Assets

- Modellen: `public/models/*.glb`
- Geluid: `public/sounds/*.m4a`
- Laad assets via `import.meta.env.BASE_URL`
- Houd de site installeerbaar: manifest, iconen van 192 en 512, service worker met fetch-handler, `display: standalone`
- Nieuwe geluiden: M4A/AAC, MP3 of WAV

Boaz Auto en Sepp Motor zijn geen GLB-modellen. Pas die meshes aan in `src/cars.js`.

## UI

Spelersteksten blijven Nederlands. Als je HUD, garage, sommen of touchbediening wijzigt, controleer het spel in de browser: starten, auto kiezen, rijden, som, crash of politie, en teruggaan naar de garage.

## Git en Pages

- Commit alleen als de gebruiker daarom vraagt
- Push alleen als de gebruiker daarom vraagt
- De live site komt uit branch `gh-pages`
- Een push naar `main` start de Actions-workflow, maar die environment-deploy faalt zolang `main` daar niet is toegestaan
- Werk de live site bij door `pages-dist` naar `gh-pages` te zetten
- Force-push niet, ook niet naar `gh-pages`, tenzij de gebruiker dat uitdrukkelijk vraagt
- Commit `node_modules`, `dist` en `pages-dist` niet

## Wat je niet moet doen

- Geen willekeurige politietimer terugzetten
- Geen tweede politieauto terugzetten
- Auto's niet opnieuw op slot zetten
- README niet laten afwijken van de echte bediening of Pages-route
- Geen geheimen of lokale paden in de repo zetten
