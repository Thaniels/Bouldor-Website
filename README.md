# 🧗 Bouldor — log-website

De website waar spelers van het fysieke kaartspel **Bouldor** hun
klimpogingen mee loggen terwijl ze in de boulderhal spelen.

**Live site:** https://thaniels.github.io/Bouldor-Website/

## Wat kan de site (prototype)?

- **Kaart scannen** met de camera via de QR-code op de kaart
  (of handmatig kiezen uit een lijst, zonder scanner).
- **Pogingen loggen**: per route toppen of gezakt, 3 pogingen per route.
  Driemaal gezakt op één route → de kaart gaat automatisch naar de aflegstapel.
  Alle routes getopt → kaart verzameld.
- **Voortgang bijhouden**: totaal punten, kaarten per tier, holds per kleur,
  tier-bonuspunten en edelen die op tafel liggen (eisen check + opeisen voor +30).
- **Logboek** van alles wat gebeurd is en een **aflegstapel**.
- **QR-blad printen** per tier, zodat je codes op de fysieke kaarten kunt plakken.
- Alles wordt **lokaal op je telefoon opgeslagen** (localStorage), dus het
  blijft bewaard als je de pagina sluit. De ↺-knop rechtsboven wist het spel.
- Taal: Nederlands, met EN-knop rechtsboven.

## Welke bestanden zijn er?

| Bestand | Wat zit erin? |
| --- | --- |
| `index.html` | De pagina zelf; laadt alle andere bestanden. |
| `styles.css` | Het uiterlijk (kleuren staan bovenaan in `:root`). |
| `app.js` | De logica: spelregels, schermen, QR-scanner. |
| `data.js` | **Alle kaarten en edelen** — pas dit aan als de kaartset verandert. |
| `manifest.json` + `icon.svg` | Zorgen dat je de site als "app" op je thuisscherm kunt zetten. |

## Zelf dingen aanpassen

- **Kaartgegevens (kosten, punten, kleuren)** → `data.js`.
  Elke rij is `["Kleur", aantal route 1, aantal route 2, ..., punten]`.
- **Teksten in beeld** → zoek ze op in `app.js` bovenin bij `TEKST` (nl en en).
- **Kleuren / uiterlijk** → `styles.css`, begin bij het kopje `:root`.
- **Regels (3 pogingen, bonussen, 30 punten per edele)** → `app.js`,
  de kopjes staan erboven (bijv. `KLIM-REGELS`, `tierBonus`).

## Lokaal testen

Open `index.html` in een browser om te zien of alles werkt.
De **QR-scanner werkt alleen via HTTPS** (bijv. de GitHub Pages-URL hierboven),
niet als je het bestand lokaal opent — kies dan handmatig een kaart uit de lijst.

## Op je telefoon (PWA)

Open de site in je browser → browsermenu → **"Toevoegen aan thuisscherm"**.
De site staat dan tussen je apps en opent op volledig scherm.

## Roadmap (volgende stappen)

1. ~~Werkend prototype met logging~~ ✅
2. Accounts met toegangscode (e-mail + wachtwoord, eenmalige code,
   QR-uitnodigingen voor gasten die 1 dag geldig zijn)
3. Gedeelde spellen: meerdere spelers in dezelfde sessie
4. Statistieken per speler over meerdere spellen heen

## Kaart-afbeeldingen tonen

- Leg PNG's van de kaarten in **`kaarten/`**, genoemd naar het kaart-id: `kaarten/T1-01.png`, `kaarten/T5-18.png` (id's zie je in `data.js` en in de QR-codes als `bouldor:card:T1-01`).
- De site toont ze automatisch in het Klim-scherm, de Kaarten-lijst, de aflegstapel en het QR-printblad. Ontbreekt een bestand, dan zie je automatisch de tekstuele kaart (fallback).
- Hernoemen vanuit GIMP-export: `node tools/hernoem-kaarten.js <map-met-originele-pngs>` (zet `Bouldor Card Tier 1 card 07 of 36.png` om naar `kaarten/T1-07.png`).
- Controleer de koppeling vóór elke commit: `node check-kaarten.js` (orphan-bestanden = fout; missende afbeeldingen = waarschuwing).
- De JS-bibliotheken (jsQR, qrcode-generator) staan in `vendor/`; als ze ontbreken valt `index.html` terug op de CDN-versie.

## Edelen & bronbestand
- Edelen (nobles) staan als `kaarten/E1.png` t/m `kaarten/E9.png` (id's uit `EDELEN` in `data.js`); ze tonen in het Overzicht.
- De bron-sheet staat als `data/Bouldor.xlsx` in de repo — daarmee is de Drive-koppeling voor dit project niet meer nodig.

## data.js syncen met de sheet
- `data.js` is gegenereerd uit `data/Bouldor.xlsx` (tabbladen Tier 1-5): kleur = eerste kolom, routes = aantellen per grade, punten = waardekolom. Kaartvolgorde = id (T1-01 = "Card 1"), dus QR-codes blijven kloppen.
- Bij wijzigingen in de sheet: exporteer de xlsx, vervang `data/Bouldor.xlsx`, en laat data.js opnieuw genereren — **verzet nooit rijen**, alleen waarden.

## Tier-versisten (toegangsvoorwaarden)
- Instelbaar per versie via het puntendoel: 100→T1-2, 150→T1-3, 200→T1-4, 300→T2-5 (bij 300 valt **Tier 1 automatisch af**).
- Een tier is pas te kiezen/scanbaar als aan `TIER_EISEN` in `data.js` is voldaan: T2 = 3×T1, T3 = 5×T1+3×T2, T4 = 5×T2+2×T3, T5 = 3×T3+2×T4.
- Geblokkeerde tiers tonen 🔒 in de Kaarten-tab en geven een toast met de eis bij scannen/kiezen.
- Een eis over een tier die **niet in het spel zit vervalt automatisch** (bij de 300pt-versie valt T1 af, dus is T2 meteen vrij — anders zou het spel onhaalbaar zijn).

## Route-kortingen (discount-mechanic)
- Per gekozen kaart geldt een korting op basis van hoeveel kaarten je **van diezelfde tier** al hebt verzameld. De deler is de **positie van de tier in het spel, geteld vanaf de laagste tier** (1-based):
  - 100pt (T1,T2): T1 = **1 kaart = 1 korting**, T2 = **2 kaarten = 1 korting**
  - 150pt (T1,T2,T3): T1 = 1, T2 = 2, T3 = **3 kaarten = 1 korting**
  - 200pt (T1-T4): 1, 2, 3, **4 kaarten = 1 korting**
  - 300pt (T2-T5, T1 eruit): T2 = 1, T3 = 2, T4 = 3, T5 = **4 kaarten = 1 korting**
- De korting treft altijd de **laagste-grade route(s)** van de kaart, hoeft niet geklommen te worden, en het effect **stapelt**. De korting is **exclusief voor de eigen tier** — kaarten van T1 geven géén korting op T2-kaarten.
- In de app zie je dit als 🏷️ korting (route staat meteen op top, knoppen uitgeschakeld). Logica: `routeKorting()` in `app.js`; test: `node tools/test-korting.js`.

## Balance-simulatie
- `node tools/balance-sim.js` — per puntendoel (100/150/200/300) x klimniveau x strategie (`punten` / `ontgrendel` / `edel` / `laag`): haalbaarheid, #kaarten, #routes geklommen, kaartpunten + tier-bonus + edelen (auto opgeëist, +30 per edele), dominante strategie per niveau. **Inclusief route-kortingen** (korting telt voor klimbaarheid, niet voor punten). Handig na elke wijziging in `data.js`.
- `node tools/sim-potje.js [N] [verbose]` — 4-speler potje-sim (150pt, T1-T3): 2 sterke (6A) + 2 zwakke (5B) klimmers, alle mechanics (tier-eisen, route-kortingen, edelen auto-claim, tier-bonussen), 75% topkans per route, 1 sterke + 1 zwakke klimmer als edel-hunter. Beurt-voor-beurt log + aggregate (winnaars, beurten, pt/route, catch-up). A/B: `KORTING=uit node tools/sim-potje.js 40` zet de catch-up uit.
- `node tools/sim-sweep.js [N]` — sweep over catch-up varianten (env: `SIM_DOEL_BONUS`, `SIM_DOEL_PUNTEN`, `SIM_DOELEN=easy`, `SIM_START_KORTING`, `SIM_MAXGRADE_OFFSET`, `KORTING=uit`). Resultaat (4 spelers, 75%/kaart, set-5=+10 en doelen ALLEEN voor ≤5B): 150pt (max 2 doelen à +10pt) = **50/50** (N=100); 200pt (max 4 doelen à +10pt) = **58/42**. Zonder die weak-only bonuses: 150pt 73/27, 200pt 85/15. In de app: setup-veld **'Mijn niveau is niet hoger dan 5B'** (`niveauMax5B`) — aanvinken lockt de speler in **T1–T2** (T3/T4/T5 kaarten niet scanbaar/kiesbaar, tier-knoppen disabled) en geeft alleen dan de weak-only bonuses: set van 5 = +10 in `tierBonus()` en (toekomstig) persoonlijke doelen. Getest in `tools/test-korting.js` sectie 9. Personele doelen: alleen voor niveau ≤5B, max per versie (100→1, 150→2, 200→4, 300→6), elk +10 pt, geen 5-pt doelen. Set-bonus: 5 kaarten van één tier = +10 (`BONUS_PER_TIER` in data.js, T1/T2).
- `node tools/analyse-kaarten.js` — balans-analyse: per tier punten vs routes/grades, holdkleur-verdeling per tier, per kleur gem. difficulty (zijn sommige holdkleuren vaker 'moeilijk'?).
- **Let op bij XLSX-sync**: de Tier 2 tab in de XLSX heeft géén kleurkolom; na regenereren uit de XLSX moeten de T2 holdkleuren opnieuw via de 9-kleuren cyclus (Yellow…Black, T2-04=Blue) — zie comment in `data.js`.
- `node tools/test-korting.js` — smoke-test voor de korting- en tier-eis-logica (delers per versie, T1-eruit- fix, auto-top op laagste grades, edelen geblokkeerd bij 100pt).
- **Edelen (nobles) doen alleen mee vanaf 150 punten** — in de 100-punten versie zijn ze uitgeschakeld in de setup en tellen ze niet mee in de score (`edelenToegestaan()` in `app.js`; balance-sim spiegelt dit). Edelen worden **automatisch** opgeëist zodra de holdkleuren-eisen gehaald zijn (`autoOpeisenEdelen()`, zoals Splendor) — de tactische keuze zit in welke holdkleuren je klimt: met de huidige eisen claimt een potje bij 150pt max 1 edele, bij 200pt meestal 0-1, bij 300pt 1-2 (zie `docs/GDD-edelen-vanaf-150pt.md`).
