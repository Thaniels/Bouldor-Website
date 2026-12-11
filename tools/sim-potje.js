#!/usr/bin/env node
// ============================================================
//  tools/sim-potje.js — 4-speler potje-simulatie (150 pt versie)
//  ------------------------------------------------------------
//  Simuleert een echt potje met ALLE mechanics uit het GDD v2.1:
//   - versies/tiers: 150 pt = T1-T3 (DOEL_TIERS)
//   - tier-versisten (TIER_EISEN; tier niet in spel => eis vervalt)
//   - route-kortingen / catch-up (deler = positie+1 vanaf laagste tier;
//     laagste grades vallen af; stapelt) — A/B: KORTING=uit
//   - PERSOONLIJKE DOELEN voor klimmers met niveau <= 5B (GDD):
//     doel behaald => 1x extra route-korting op je volgende kaart +
//     nieuw doel. Doelen: 5x T1 / 1x T2 / 3x zelfde holdkleur /
//     3 kaarten totaal / 5 pt uit T1-kaarten
//   - edelen (E1-E9): 5 random in het spel (spelers+1, Splendor-stijl),
//     AUTOMATISCH opgeëist zodra holdkleuren-eisen gehaald (+30)
//   - tier-bonussen (BONUS_PER_TIER)
//   - klimmen: per KAART 75% kans (1 op 4 kaarten wordt niet gehaald,
//     bv. verkeerde inschatting); mislukte kaart blijft op de muur
//
//  Spelers: 2 sterke klimmers (6A) + 2 zwakkere (5B). Één sterke en één
//  zwakkere klimmer zijn "edel-hunter". Zwakke klimmers hebben
//  persoonlijke doelen (catch-up). In de log zie je per beurt waar
//  korting / persoonlijk doel / edele binnenkomt.
//
//  Gebruik:  node tools/sim-potje.js [N] [verbose]   (env: KORTING=uit)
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
const P_KAART = 0.75; // 75% kans per kaart (1 op 4 mis)

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KORTING_AAN = process.env.KORTING !== "uit";
function routeKorting(tier, cpt) {
  if (!KORTING_AAN) return 0;
  const s = TIERS.slice().sort(function (a, b) { return a - b; });
  const p = s.indexOf(tier);
  if (p < 0) return 0;
  return Math.floor((cpt[tier] || 0) / (p + 1));
}
function effRoutes(k, cpt, extra) {
  const r = [];
  Object.keys(k.routes).forEach(function (g) { for (let i = 0; i < k.routes[g]; i++) r.push(g); });
  const ko = Math.min(routeKorting(k.tier, cpt) + (extra || 0), r.length);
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
function kaart(id) { return KAARTEN.find(function (x) { return x.id === id; }); }

// ---- persoonlijke doelen (alleen niveau <= 5B) ----
// env-tuning voor de sweep: SIM_DOEL_BONUS (extra routes per doel), SIM_DOEL_PUNTEN (>0 = punten ipv korting),
// SIM_DOELEN=easy (makkelijke doelen eerst), SIM_START_KORTING (weak begint met X gratis route-kortingen)
const DOEL_BONUS = Number(process.env.SIM_DOEL_BONUS || 1);
const DOEL_PUNTEN = Number(process.env.SIM_DOEL_PUNTEN || 0);
const START_KORTING = Number(process.env.SIM_START_KORTING || 0);
const GRADE_OFFSET = Number(process.env.SIM_MAXGRADE_OFFSET || 0); // 5B klimmer mag dan bv. 5C-routes proberen
const PERS_DOELEN_STD = [
  { id: "5x T1 kaarten", check: function (sp) { return (sp.perTier[1] || 0) >= 5; } },
  { id: "1x T2 kaart", check: function (sp) { return (sp.perTier[2] || 0) >= 1; } },
  { id: "3x zelfde holdkleur", check: function (sp) { return Object.keys(sp.holds).some(function (c) { return sp.holds[c] >= 3; }); } },
  { id: "3 kaarten totaal", check: function (sp) { return sp.verzameld.length >= 3; } },
  { id: "5 pt uit T1-kaarten", check: function (sp) { return sp.verzameld.filter(function (id) { const k = kaart(id); return k && k.tier === 1; }).reduce(function (s, id) { return s + kaart(id).punten; }, 0) >= 5; } },
];
const PERS_DOELEN_EASY = [
  { id: "3 kaarten totaal", check: function (sp) { return sp.verzameld.length >= 3; } },
  { id: "5x T1 kaarten", check: function (sp) { return (sp.perTier[1] || 0) >= 5; } },
  { id: "1x T2 kaart", check: function (sp) { return (sp.perTier[2] || 0) >= 1; } },
  { id: "3x zelfde holdkleur", check: function (sp) { return Object.keys(sp.holds).some(function (c) { return sp.holds[c] >= 3; }); } },
  { id: "5 pt uit T1-kaarten", check: function (sp) { return sp.verzameld.filter(function (id) { const k = kaart(id); return k && k.tier === 1; }).reduce(function (s, id) { return s + kaart(id).punten; }, 0) >= 5; } },
];
const PERS_DOELEN = process.env.SIM_DOELEN === "easy" ? PERS_DOELEN_EASY : PERS_DOELEN_STD;

function makeSpeler(naam, niveau, hunter) {
  const zwak = gradeRank[niveau] <= gradeRank["5B"];
  return {
    naam: naam, niveau: niveau, hunter: hunter, zwak: zwak,
    verzameld: [], perTier: {}, holds: {}, edelen: [],
    routesGeprobeerd: 0, routesGelukt: 0, mislukteKaarten: 0,
    doelIndex: 0, extraKorting: (zwak ? START_KORTING : 0), doelenBehaald: 0, puntenBonus: 0,
    totaal: function () {
      const kp = this.verzameld.reduce(function (s, id) { const k = kaart(id); return s + (k ? k.punten : 0); }, 0);
      return kp + tierBonus(this.perTier) + this.edelen.length * 30 + this.puntenBonus;
    },
  };
}

function kiesKaart(speler, edelenInSpel, pool, rnd) {
  const kand = pool.filter(function (k) {
    return TIERS.includes(k.tier) && tierUnlocked(k.tier, speler.perTier) &&
      effRoutes(k, speler.perTier, 0).every(function (g) { return gradeRank[g] <= gradeRank[speler.niveau] + GRADE_OFFSET; });
  });
  if (!kand.length) return null;
  if (speler.hunter) {
    const open = edelenInSpel.filter(function (e) { return !speler.edelen.includes(e.id); })
      .sort(function (a, b) { return gap(a, speler.holds) - gap(b, speler.holds); });
    const target = open[0];
    if (target && gap(target, speler.holds) <= 8) {
      const helpt = kand.filter(function (k) { return Object.keys(target.eisen).includes(k.kleur); });
      if (helpt.length) { helpt.sort(function (a, b) { return b.punten - a.punten; }); return helpt[0]; }
    }
  }
  kand.sort(function (a, b) { return b.punten - a.punten; });
  const top = kand.slice(0, Math.min(3, kand.length));
  return top[Math.floor(rnd() * top.length)];
}

function speelPotje(seed, verbose) {
  const rnd = mulberry32(seed);
  const edelenInSpel = EDELEN.slice().sort(function () { return rnd() - 0.5; }).slice(0, 5);
  const spelers = [
    makeSpeler("Sterk-1 (6A)", "6A", true),
    makeSpeler("Sterk-2 (6A)", "6A", false),
    makeSpeler("Zwak-1 (5B)", "5B", false),
    makeSpeler("Zwak-2 (5B)", "5B", true),
  ];
  let pool = KAARTEN.filter(function (k) { return TIERS.includes(k.tier); });
  const log = [];
  let beurt = 0, geindigd = false;

  while (!geindigd && beurt < 300) {
    beurt++;
    for (const sp of spelers) {
      const k = kiesKaart(sp, edelenInSpel, pool, rnd);
      if (!k) { if (verbose) log.push("beurt " + beurt + ": " + sp.naam + " geen klimbare kaart"); continue; }
      // persoonlijk doel check (zwakke klimmers): bij behalen -> +1 extra route-korting
      if (sp.zwak) {
        const doel = PERS_DOELEN[sp.doelIndex % PERS_DOELEN.length];
        if (doel.check(sp)) {
          sp.doelenBehaald++;
          sp.doelIndex++;
          if (DOEL_PUNTEN > 0) {
            sp.puntenBonus += DOEL_PUNTEN;
            log.push("beurt " + beurt + ": " + sp.naam + " PERSOONLIJK DOEL '" + doel.id + "' behaald → +" + DOEL_PUNTEN + " pt (nieuw doel: " + PERS_DOELEN[sp.doelIndex % PERS_DOELEN.length].id + ")");
          } else {
            sp.extraKorting += DOEL_BONUS;
            log.push("beurt " + beurt + ": " + sp.naam + " PERSOONLIJK DOEL '" + doel.id + "' behaald → +" + DOEL_BONUS + " route-korting op volgende kaart (nieuw doel: " + PERS_DOELEN[sp.doelIndex % PERS_DOELEN.length].id + ")");
          }
        }
      }
      const routesVol = Object.keys(k.routes).reduce(function (s, g) { return s + k.routes[g]; }, 0); // alle routes van de kaart
      const routes = effRoutes(k, sp.perTier, sp.extraKorting);
      if (routes.length < routesVol) {
        const ko = routesVol - routes.length;
        const koRoute = routeKorting(k.tier, sp.perTier);
        log.push("beurt " + beurt + ": " + sp.naam + " kaart " + k.id + ": " + routesVol + "→" + routes.length + " routes (korting -" + ko + (koRoute > 0 ? ": " + koRoute + "x route-korting" : "") + (sp.extraKorting > 0 ? " +1 persoonlijk doel" : "") + ")");
      }
      sp.extraKorting = 0;
      sp.routesGeprobeerd += routes.length;
      const ok = rnd() <= P_KAART; // 75% kans per kaart
      if (ok) {
        sp.routesGelukt += routes.length;
        sp.verzameld.push(k.id);
        sp.perTier[k.tier] = (sp.perTier[k.tier] || 0) + 1;
        sp.holds[k.kleur] = (sp.holds[k.kleur] || 0) + 1;
        pool = pool.filter(function (x) { return x.id !== k.id; });
        edelenInSpel.forEach(function (e) {
          if (!sp.edelen.includes(e.id) && gap(e, sp.holds) === 0) {
            sp.edelen.push(e.id);
            log.push("beurt " + beurt + ": " + sp.naam + " claimt ⬡ " + e.id + " (+30, auto)");
          }
        });
        log.push("beurt " + beurt + ": " + sp.naam + " +" + k.punten + "pt (" + k.id + ", " + routes.length + "r) → " + sp.totaal() + " pt" +
          (sp.edelen.length ? " [edelen: " + sp.edelen.join(",") + "]" : ""));
      } else {
        sp.mislukteKaarten++;
        log.push("beurt " + beurt + ": " + sp.naam + " mist " + k.id + " (1 op 4) → kaart blijft op de muur");
      }
      if (sp.totaal() >= DOEL) geindigd = true;
    }
    if (verbose) {
      console.log("beurt " + String(beurt).padStart(3) + " | " + spelers.map(function (s) { return s.naam.split(" ")[0] + "=" + s.totaal(); }).join("  "));
    }
  }
  const stand = spelers.slice().sort(function (a, b) { return b.totaal() - a.totaal(); });
  return { spelers: spelers, stand: stand, beurten: beurt, log: log, edelenInSpel: edelenInSpel.map(function (e) { return e.id; }) };
}

// ---- run ----
const N = Number(process.argv[2] || 40);
const VERBOSE = process.argv[3] === "verbose";
console.log("=== Bouldor potje-sim: 150pt (T1-T3), 4 spelers: 2x 6A (Sterk) + 2x 5B (Zwak) ===");
console.log("Mechanics: tier-eisen, route-kortingen [KORTING=" + (KORTING_AAN ? "aan" : "UIT") + "], PERSOONLIJKE DOELEN (zwak, bonus=" + DOEL_BONUS + "r" + (DOEL_PUNTEN > 0 ? " / +" + DOEL_PUNTEN + "pt" : "") + ", " + (process.env.SIM_DOELEN === "easy" ? "easy" : "std") + ", startKorting=" + START_KORTING + "), edelen auto-claim (5 in spel), tier-bonussen. Per kaart 75% kans. Sterk-1 en Zwak-2 zijn edel-hunters.\n");

if (VERBOSE) {
  console.log("--- potje #1 verbose: beurt-voor-beurt ---");
  const g1 = speelPotje(1, true);
  console.log("\n--- log potje #1 (korting / doelen / edelen gemarkeerd) ---");
  g1.log.forEach(function (l) { console.log(l); });
  console.log("\nEindstand potje #1:");
  g1.stand.forEach(function (s, i) {
    console.log((i + 1) + ". " + s.naam + " — " + s.totaal() + " pt | kaarten " + s.verzameld.length +
      " (T1:" + (s.perTier[1] || 0) + " T2:" + (s.perTier[2] || 0) + " T3:" + (s.perTier[3] || 0) + ")" +
      " | routes " + s.routesGelukt + "/" + s.routesGeprobeerd + " | mislukt " + s.mislukteKaarten +
      " | doelen " + s.doelenBehaald + " | edelen " + (s.edelen.join(",") || "-") +
      " | pt/route " + (s.routesGeprobeerd ? (s.totaal() / s.routesGeprobeerd).toFixed(2) : "-"));
  });
}

let winSterk = 0, winZwak = 0, totBeurten = 0;
let totDoelenZwak = 0, totEdelenHunter = 0, totEdelenNiet = 0;
let routesS = 0, routesZ = 0, ptS = 0, ptZ = 0, t3S = 0, t3Z = 0, kaartenS = 0, kaartenZ = 0;
for (let seed = 1; seed <= N; seed++) {
  const g = speelPotje(seed, false);
  const w = g.stand[0];
  if (w.niveau === "6A") winSterk++; else winZwak++;
  totBeurten += g.beurten;
  g.spelers.forEach(function (s) {
    if (s.niveau === "6A") { routesS += s.routesGeprobeerd; ptS += s.totaal(); t3S += (s.perTier[3] || 0); kaartenS += s.verzameld.length; }
    else { routesZ += s.routesGeprobeerd; ptZ += s.totaal(); t3Z += (s.perTier[3] || 0); kaartenZ += s.verzameld.length; totDoelenZwak += s.doelenBehaald; }
    if (s.hunter) totEdelenHunter += s.edelen.length; else totEdelenNiet += s.edelen.length;
  });
}
console.log("\n=== Aggregate over " + N + " potjes (seed 1.." + N + ") ===");
console.log("Winnaar sterk (6A): " + winSterk + "x | zwak (5B): " + winZwak + "x  (" + (100 * winSterk / N).toFixed(0) + "% vs " + (100 * winZwak / N).toFixed(0) + "%)");
console.log("Gem. beurten per potje: " + (totBeurten / N).toFixed(1));
console.log("T3-kaarten gepakt: sterk gem. " + (t3S / (2 * N)).toFixed(2) + " per speler | zwak gem. " + (t3Z / (2 * N)).toFixed(2) + " per speler  ← 5B klimt (bijna) geen T3 (grades 5C/6A te hoog)");
console.log("Kaarten verzameld: sterk " + (kaartenS / (2 * N)).toFixed(1) + " | zwak " + (kaartenZ / (2 * N)).toFixed(1));
console.log("Routes geprobeerd: sterk " + (routesS / (2 * N)).toFixed(1) + " | zwak " + (routesZ / (2 * N)).toFixed(1));
console.log("pt per route: sterk " + (ptS / routesS).toFixed(2) + " | zwak " + (ptZ / routesZ).toFixed(2) + "  ← catch-up: zwak haalt meer uit elke route (korting + persoonlijke doelen)");
console.log("Totaal pt: sterk " + (ptS / (2 * N)).toFixed(1) + " | zwak " + (ptZ / (2 * N)).toFixed(1));
console.log("Persoonlijke doelen behaald per zwakke klimmer: " + (totDoelenZwak / (2 * N)).toFixed(2));
console.log("Edelen: per edel-hunter " + (totEdelenHunter / N).toFixed(2) + " | per gewone speler " + (totEdelenNiet / (2 * N)).toFixed(2));
