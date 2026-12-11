#!/usr/bin/env node
// ============================================================
//  tools/sim-potje.js — 4-speler potje-simulatie (150 pt versie)
//  ------------------------------------------------------------
//  Simuleert een echt potje met ALLE mechanics uit het GDD v2.1:
//   - versies/tiers: 150 pt = T1-T3 (DOEL_TIERS)
//   - tier-versisten (TIER_EISEN; tier niet in spel => eis vervalt)
//   - route-kortingen (deler = positie+1 vanaf laagste tier; laagste
//     grades vallen af en hoeven niet geklommen; stapelt)
//   - edelen (E1-E9): 5 random edelen in het spel (spelers+1, Splendor-stijl),
//     AUTOMATISCH opgeëist zodra holdkleuren-eisen gehaald (+30)
//   - tier-bonussen (BONUS_PER_TIER)
//   - klimmen: per route 75% kans om te topperen (3 pogingen in de app,
//     hier gemodelleerd als 1 kans per route); bij mislukken gaat de kaart
//     terug de "muur" in (in de gym blijft de boulder hangen)
//
//  Spelers: 2 sterke klimmers (projectniveau 6A) + 2 zwakkere (5B).
//  Één sterke en één zwakkere klimmer zijn "edel-hunter" (gaan bewust voor
//  holdkleuren van een edele). De anderen pakken "gemiddeld": de
//  kaart met de meeste punten die mag/haalt.
//
//  Output: beurt-voor-beurt puntenverloop per potje + aggregate over
//  N potjes (winnaars, beurten, edelen, routes, catch-up/korting effect).
//
//  Gebruik:  node tools/sim-potje.js [aantalPotjes] [verbose]
// ============================================================
const fs = require("fs");
const path = require("path");

const dataCode = fs.readFileSync(path.join(__dirname, "..", "data.js"), "utf8");
const D = eval(dataCode + "\n;({KAARTEN:KAARTEN, TIER_EISEN:TIER_EISEN, EDELEN:EDELEN, BONUS_PER_TIER:BONUS_PER_TIER});");
const KAARTEN = D.KAARTEN;
const TIER_EISEN = D.TIER_EISEN;
const EDELEN = D.EDELEN;
const BONUS_PER_TIER = D.BONUS_PER_TIER;
const appCode = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const DOEL_TIERS = eval("(" + appCode.match(/const DOEL_TIERS = (\{[\s\S]*?\});/)[1] + ")");

const DOEL = 150;
const TIERS = DOEL_TIERS[DOEL]; // [1,2,3]
const GRADES = ["3", "4", "5A", "5B", "5C", "6A", "6B", "6C", "7A", "7B"];
const gradeRank = {};
GRADES.forEach(function (g, i) { gradeRank[g] = i; });

// seeded RNG (mulberry32) zodat potjes reproduceerbaar zijn
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KORTING_AAN = process.env.KORTING !== "uit"; // A/B test: KORTING=uit schakelt catch-up uit
function routeKorting(tier, cpt) {
  if (!KORTING_AAN) return 0;
  const s = TIERS.slice().sort(function (a, b) { return a - b; });
  const p = s.indexOf(tier);
  if (p < 0) return 0;
  return Math.floor((cpt[tier] || 0) / (p + 1));
}
function effRoutes(k, cpt) {
  const r = [];
  Object.keys(k.routes).forEach(function (g) { for (let i = 0; i < k.routes[g]; i++) r.push(g); });
  const ko = Math.min(routeKorting(k.tier, cpt), r.length);
  return r.map(function (g, i) { return i; }).sort(function (a, b) { return gradeRank[r[a]] - gradeRank[r[b]]; }).slice(ko).map(function (i) { return r[i]; });
}
function tierUnlocked(tier, cpt) {
  const e = TIER_EISEN[tier];
  if (!e) return true;
  return Object.keys(e).every(function (t) { return !TIERS.includes(Number(t)) || (cpt[t] || 0) >= e[t]; });
}
function tierBonus(tt) {
  let s = 0;
  Object.keys(BONUS_PER_TIER).forEach(function (t) { const n = tt[t] || 0; BONUS_PER_TIER[t].forEach(function (p) { if (n >= p[0]) s += p[1]; }); });
  return s;
}
function gap(e, holds) {
  return Object.keys(e.eisen).reduce(function (s, c) { return s + Math.max(0, e.eisen[c] - (holds[c] || 0)); }, 0);
}

function makeSpeler(naam, niveau, hunter) {
  return {
    naam: naam, niveau: niveau, hunter: hunter,
    verzameld: [], perTier: {}, holds: {}, edelen: [],
    routesGeprobeerd: 0, routesGelukt: 0, mislukteKaarten: 0,
    totaal: function () {
      const kp = this.verzameld.reduce(function (s, id) { const k = KAARTEN.find(function (x) { return x.id === id; }); return s + (k ? k.punten : 0); }, 0);
      return kp + tierBonus(this.perTier) + this.edelen.length * 30;
    },
  };
}

function kiesKaart(speler, edelenInSpel, pool, rnd) {
  const cpt = speler.perTier;
  const kand = pool.filter(function (k) {
    return TIERS.includes(k.tier) && tierUnlocked(k.tier, cpt) &&
      effRoutes(k, cpt).every(function (g) { return gradeRank[g] <= gradeRank[speler.niveau]; });
  });
  if (!kand.length) return null;
  // edel-hunter: mik op target edele (kleinste gap)
  if (speler.hunter) {
    const open = edelenInSpel.filter(function (e) { return !speler.edelen.includes(e.id); })
      .sort(function (a, b) { return gap(a, speler.holds) - gap(b, speler.holds); });
    const target = open[0];
    if (target && gap(target, speler.holds) <= 8) {
      const helpt = kand.filter(function (k) { return Object.keys(target.eisen).includes(k.kleur); });
      if (helpt.length) {
        helpt.sort(function (a, b) { return b.punten - a.punten; });
        return helpt[0];
      }
    }
  }
  // gemiddeld: pak de kaart met de meeste punten (random tiebreak in top 3)
  kand.sort(function (a, b) { return b.punten - a.punten; });
  const top = kand.slice(0, Math.min(3, kand.length));
  return top[Math.floor(rnd() * top.length)];
}

function speelPotje(seed, verbose) {
  const rnd = mulberry32(seed);
  const edelenInSpel = EDELEN.slice().sort(function () { return rnd() - 0.5; }).slice(0, 5); // spelers+1
  const spelers = [
    makeSpeler("Sterk-1 (6A)", "6A", true),   // edel-hunter
    makeSpeler("Sterk-2 (6A)", "6A", false),
    makeSpeler("Zwak-1 (5B)", "5B", false),
    makeSpeler("Zwak-2 (5B)", "5B", true),     // edel-hunter
  ];
  let pool = KAARTEN.filter(function (k) { return TIERS.includes(k.tier); });
  const P_TOP = 0.75; // 75% kans per route
  const log = [];
  let beurt = 0;
  let geindigd = false;

  while (!geindigd && beurt < 200) {
    beurt++;
    for (const sp of spelers) {
      const k = kiesKaart(sp, edelenInSpel, pool, rnd);
      if (!k) { log.push("beurt " + beurt + ": " + sp.naam + " geen klimbare kaart"); continue; }
      const routes = effRoutes(k, sp.perTier);
      sp.routesGeprobeerd += routes.length;
      let ok = true;
      for (const g of routes) {
        sp.routesGelukt += 0;
        if (rnd() > P_TOP) { ok = false; break; }
        sp.routesGelukt++;
      }
      if (ok) {
        sp.verzameld.push(k.id);
        sp.perTier[k.tier] = (sp.perTier[k.tier] || 0) + 1;
        sp.holds[k.kleur] = (sp.holds[k.kleur] || 0) + 1;
        pool = pool.filter(function (x) { return x.id !== k.id; });
        // edelen automatisch opeisen
        edelenInSpel.forEach(function (e) {
          if (!sp.edelen.includes(e.id) && gap(e, sp.holds) === 0) {
            sp.edelen.push(e.id);
            log.push("beurt " + beurt + ": " + sp.naam + " claimt ⬡ " + e.id + " (+30)");
          }
        });
        log.push("beurt " + beurt + ": " + sp.naam + " +" + k.punten + "pt (" + k.id + ", " + routes.length + " routes) → " + sp.totaal() + " pt" +
          (sp.edelen.length ? " [edelen: " + sp.edelen.join(",") + "]" : ""));
      } else {
        sp.mislukteKaarten++;
        log.push("beurt " + beurt + ": " + sp.naam + " mist " + k.id + " → kaart blijft op de muur");
      }
      if (sp.totaal() >= DOEL) geindigd = true;
    }
    if (verbose) {
      console.log("beurt " + String(beurt).padStart(3) + " | " + spelers.map(function (s) { return s.naam.split(" ")[0] + "=" + s.totaal(); }).join("  "));
    }
  }
  // eindstand sorteren
  const stand = spelers.slice().sort(function (a, b) { return b.totaal() - a.totaal(); });
  return { spelers: spelers, stand: stand, beurten: beurt, log: log, edelenInSpel: edelenInSpel.map(function (e) { return e.id; }) };
}

// ---- run ----
const N = Number(process.argv[2] || 20);
const VERBOSE = process.argv[3] === "verbose";
console.log("=== Bouldor potje-sim: 150pt versie (T1-T3), 4 spelers: 2x 6A (Sterk), 2x 5B (Zwak) ===  [route-korting: " + (KORTING_AAN ? " AAN" : " UIT (A/B)") + "]");
console.log("Mechanics: tier-eisen, route-kortingen (catch-up), edelen auto-claim (5 in spel), tier-bonussen. Per route 75% topkans. Sterk-1 en Zwak-2 zijn edel-hunters.\n");

if (VERBOSE) {
  console.log("--- potje #1ienen verbose: beurt-voor-beurt ---".replace("#1ienen", "#1"));
  const g1 = speelPotje(1, true);
  console.log("\n--- log potje #1 ---");
  g1.log.forEach(function (l) { console.log(l); });
  console.log("\nEindstand potje #1:");
  g1.stand.forEach(function (s, i) {
    console.log((i + 1) + ". " + s.naam + " — " + s.totaal() + " pt | kaarten " + s.verzameld.length +
      " | routes " + s.routesGelukt + "/" + s.routesGeprobeerd + " | mislukt " + s.mislukteKaarten +
      " | edelen " + (s.edelen.join(",") || "-") + " | pt/route " + (s.routesGeprobeerd ? (s.totaal() / s.routesGeprobeerd).toFixed(2) : "-"));
  });
}

let winSterk = 0, winZwak = 0;
let totBeurten = 0, totEdelenHunter = 0, totEdelenNiet = 0;
let totRoutesSterk = 0, totRoutesZwak = 0, totPuntenSterk = 0, totPuntenZwak = 0;
for (let seed = 1; seed <= N; seed++) {
  const g = speelPotje(seed, false);
  const winnaar = g.stand[0];
  if (winnaar.niveau === "6A") winSterk++; else winZwak++;
  totBeurten += g.beurten;
  g.spelers.forEach(function (s) {
    if (s.niveau === "6A") { totRoutesSterk += s.routesGeprobeerd; totPuntenSterk += s.totaal(); }
    else { totRoutesZwak += s.routesGeprobeerd; totPuntenZwak += s.totaal(); }
    if (s.hunter) totEdelenHunter += s.edelen.length; else totEdelenNiet += s.edelen.length;
  });
}
console.log("\n=== Aggregate over " + N + " potjes (seed 1.." + N + ") ===");
console.log("Winnaar is sterke klimmer (6A): " + winSterk + "x | zwakke klimmer (5B): " + winZwak + "x");
console.log("Gemiddeld aantal beurten per potje: " + (totBeurten / N).toFixed(1));
console.log("Gemiddeld edelen per edel-hunter: " + (totEdelenHunter / N).toFixed(2) + " | per gewone speler: " + (totEdelenNiet / (2 * N)).toFixed(2));
console.log("Gemiddeld routes geprobeerd per sterke klimmer: " + (totRoutesSterk / (2 * N)).toFixed(1) + " | per zwakke: " + (totRoutesZwak / (2 * N)).toFixed(1));
console.log("Gemiddeld totaal pt per sterke klimmer: " + (totPuntenSterk / (2 * N)).toFixed(1) + " | per zwakke: " + (totPuntenZwak / (2 * N)).toFixed(1));
console.log("pt per route: sterk " + (totPuntenSterk / totRoutesSterk).toFixed(2) + " | zwak " + (totPuntenZwak / totRoutesZwak).toFixed(2));

// catch-up analyse: routes per kaart voor zwak vs sterk (korting effect)
let totKaartenSterk = 0, totKaartenZwak = 0;
for (let seed = 1; seed <= N; seed++) {
  const g = speelPotje(seed, false);
  g.spelers.forEach(function (s) {
    if (s.niveau === "6A") totKaartenSterk += s.verzameld.length;
    else totKaartenZwak += s.verzameld.length;
  });
}
console.log("Gemiddeld kaarten verzameld: sterk " + (totKaartenSterk / (2 * N)).toFixed(1) + " | zwak " + (totKaartenZwak / (2 * N)).toFixed(1));
console.log("Gemiddeld routes per kaart: sterk " + (totRoutesSterk / totKaartenSterk).toFixed(2) + " | zwak " + (totRoutesZwak / totKaartenZwak).toFixed(2) + "  ← lager = catch-up/korting werkt (zwakke klimmers hoeven minder routes te klimmen per kaart)");
