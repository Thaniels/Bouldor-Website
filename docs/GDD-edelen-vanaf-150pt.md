# GDD-wijziging v2.1 — edelen (nobles)

**Regel:** In de **100-punten versie doen edelen (noble climber cards) niet mee** —
gericht op onervaren / jonge boulderaars; de mechaniek is daar te complex.
Vanaf **150 / 200 / 300 punten** zijn edelen wel in het spel (kies in de app welke er liggen).

Dit zit in de app (`edelenToegestaan()` in `app.js`: `puntendoel >= 150`),
getest in `tools/test-korting.js` (sectie 7) en meegenomen in `tools/balance-sim.js`.

Teecture in de GDD: bij "Integrating Noble Climber Cards" / "Edele klimmerkaarten" ergänzen:
"Nobles are only in play from 150 points up; the 100-point version is played without nobles."
NL: "Edelen doen alleen mee vanaf 150 punten; de 100-punten versie wordt zonder edelen gespeeld."

## Design-intentie: edelen zijn een tactische keuze, geen automatisme

Net als in Splendor wordt lang niet in elk potje een edele geclaimd. Met de huidige
eisen (8-9 kaarten van 3-4 holdkleuren) laat de balance-sim zien:

- 100 pt: edelen uitgeschakeld (0 edelen)
- 150 pt: max 1 edele per potje (alleen als je er bewust voor gaat)
- 200 pt: meestal 0-1, max 2
- 300 pt: 1-2 edelen mogelijk — pas hier loont het om er tactisch op te sturen

In de app is opeisen handmatig (knop "Opeisen (+30)"), in tegenstelling tot Splendor
(waar een noble automatisch "bezoekt"): in Bouldor is het een bewuste tactische keuze.

## Tactische keuze = welke holdkleuren je klimt/pakt (niet het opeisen zelf)

De strategische Entscheidung zit in het kiezen van kaarten met de holdkleur die je
nodig hebt voor een edele (klimmen, pakken én reserveren in het fysieke spel) —
daarom hebben kaarten een holdkleur. Het opeisen van de edele zelf is alleen de
afrekening; in de app is dat handmatig (knop "Opeisen (+30)").

In de app zie je daarom overal de holdkleur: op de klimkaart, in de kiezer-lijsten,
in de aflegstapel, en in het edelen-paneel met live voortgang per kleur
(bijv. "3× Yellow (2)"), plus het holdkleuren-overzicht in het Overzicht-tab.

## v2.1 update — limieten & set-bonus (sim-bevestigd)

- **Persoonlijke doelen**: alleen voor klimmers ≤ 5B; max aantal te kiezen doelen per versie: **100pt → 1, 150pt → 2, 200pt → 4, 300pt → 6**. Elk doel = **+10 pt** (geen 5-pt doelen meer). Ladder stuurt naar een edele: 3x zelfde holdkleur → 3+3 van twee holdkleuren → 3 kaarten totaal → 5x T1 → 1x T2 → 8 kaarten totaal.
- **Set-bonus (catch-up)**: set van **5 kaarten van één tier = +10 pt** (T1 en T2 toegevoegd in `BONUS_PER_TIER`, data.js).
- Sim (150pt, 2×6A vs 2×5B, 75%/kaart): kale basis 77/23 sterk/zwak → met set-5 + 2 doelen à +10 = **64/36**; +20pt per doel of 5C-offset = 58/42. 200pt (4 doelen à +10): 70/30.

- **BELANGRIJK (sim-bevestigd, N=100)**: set-5=+10 én persoonlijke doelen gelden **ALLEEN voor klimmers ≤ 5B** (6A krijgt ze niet). Dan is 150pt = **50/50** sterk/zwak (eerlijk potje) en 200pt = **58/42**. Zonder deze restrictie: 150pt 73/27, 200pt 85/15.
