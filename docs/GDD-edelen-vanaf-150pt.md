# GDD-wijziging v2.1 — edelen (nobles)

**Regel:** In de **100-punten versie doen edelen (noble climber cards) niet mee** —
gericht op onervaren / jonge boulderaars; de mechaniek is daar te complex.
Vanaf **150 / 200 / 300 punten** zijn edelen wel in het spel (kies in de app welke er liggen).

Dit zit in de app (`edelenToegestaan()` in `app.js`: `puntendoel >= 150`),
getest in `tools/test-korting.js` (sectie 7) en meegenomen in `tools/balance-sim.js`.

Teecture in de GDD: bij "Integrating Noble Climber Cards" / "Edele klimmerkaarten" ergänzen:
"Nobles are only in play from 150 points up; the 100-point version is played without nobles."
NL: "Edelen doen alleen mee vanaf 150 punten; de 100-punten versie wordt zonder edelen gespeeld."
