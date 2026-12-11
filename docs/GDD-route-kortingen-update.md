# GDD update — route-kortingen (v2.1)

Vervang in de Google Doc **Bouldor GDD** de vier oude korting-blokken
(EN: "Discounts for Color Collection" / "Discounts for Hold-Colour Collection";
NL: "Korting per kleur" / "Korting per holdkleur") door onderstaande tekst.
Dezelfde regel zit in de app (`routeKorting()` in `app.js`) en in `tools/test-korting.js`.

## English (vervang "Discounts for ... Collection")

* Route discounts (korting) — per tier, NOT per hold colour:
  * For each card you choose to climb, you get route discounts based on how many cards of that SAME tier you have already collected. The divisor is the tier's position in the game, counted from the lowest tier in play (1-based):
    - 100-point game (Tier 1 + Tier 2): Tier 1 = 1 card per discount, Tier 2 = 2 cards per discount.
    - 150-point game (Tier 1-3): 1 / 2 / 3 cards per discount.
    - 200-point game (Tier 1-4): 1 / 2 / 3 / 4 cards per discount.
    - 300-point game (Tier 2-5, Tier 1 is removed from the game): Tier 2 = 1, Tier 3 = 2, Tier 4 = 3, Tier 5 = 4 cards per discount.
  * A discount removes the lowest-grade route(s) of the chosen card — those routes do NOT need to be climbed.
  * Discounts stack (e.g. 3 collected Tier 1 cards = 3 routes off a Tier 1 card) and are capped at the card's total number of routes.
  * Discounts are exclusive to their own tier: collected Tier 1 cards give NO discount on Tier 2 cards.
  * If a tier is not in play (e.g. Tier 1 in the 300-point game), the progression requirement that references it is waived — Tier 2 is immediately available.

## Nederlands (vervang "Korting per kleur/holdkleur")

* Route-kortingen (korting) — per tier, NIET per holdkleur:
  * Voor elke kaart die je kiest om te klimmen, krijg je route-kortingen op basis van hoeveel kaarten van dieZELFDE tier je al hebt verzameld. De deler is de positie van de tier in het spel, geteld vanaf de laagste tier in het spel (1-based):
    - 100-punten spel (Tier 1 + Tier 2): Tier 1 = 1 kaart per korting, Tier 2 = 2 kaarten per korting.
    - 150-punten spel (Tier 1-3): 1 / 2 / 3 kaarten per korting.
    - 200-punten spel (Tier 1-4): 1 / 2 / 3 / 4 kaarten per korting.
    - 300-punten spel (Tier 2-5, Tier 1 valt uit het spel): Tier 2 = 1, Tier 3 = 2, Tier 4 = 3, Tier 5 = 4 kaarten per korting.
  * Een korting schrapt de route(s) met de laagste moeilijkheidsgraad van de gekozen kaart — die hoef je NIET te klimmen.
  * Kortingen stapelen (bijv. 3 verzamelde Tier 1-kaarten = 3 routes eraf bij een Tier 1-kaart) en zijn begrensd op het aantal routes van de kaart.
  * Kortingen zijn exclusief voor de eigen tier: verzamelde Tier 1-kaarten geven GEEN korting op Tier 2-kaarten.
  * Als een tier niet in het spel zit (bijv. Tier 1 in het 300-punten spel), vervalt de toegangseis die daarnaar verwijst — Tier 2 is dan meteen beschikbaar.

## Waarom deze Änderung
- Korting is per TIER (positie vanaf de laagste tier in het spel), niet per holdkleur.
- De korting treft de laagste-grade route(s) van de gekozen kaart; stapelt; begrensd op #routes.
- Exestensief per tier: geen overdracht naar andere tiers.
- Tier die niet in het spel zit (T1 bij 300 pt) => toegangseis vervalt (T2 meteen vrij).
