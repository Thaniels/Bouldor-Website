#!/usr/bin/env node
// ============================================================
//  tools/sim-potje.js — 4-speler potje-simulatie (150/200 pt)
//  ------------------------------------------------------------
//  Alle mechanics uit GDD v2.1:
//   - versie via env SIM_DOEL (150 of 200): tiers via DOEL_TIERS
//   - tier-versisten (TIER_EISEN; tier niet in spel => eis vervalt)
//   - route-kortingen / catch-up (deler = positie+1; A/B: KORTING=uit)
//   - tier-set bonus uit data.js BONUS_PER_TIER (incl. set van 5 = +10)
//     A/B: SIM_SETBONUS=uit
//   - PERSOONLIJKE DOELEN voor klimmers <= 5B, max per versie
//     (150pt = 2, 200pt = 4), elk doel = +10 pt, ladder stuurt naar
//     een edele (holdkleuren). Env: SIM_DOEL_PUNTEN (std 10), SIM_DOELEN_UIT=1
//   - edelen (E1-E9): 5 random in het spel vanaf 150pt (spelers+1),
//     AUTOMATISCH opgeëist (+30) — bij 100pt geen edelen
//   - klimmen: per KAART 75% kans (1 op 4 mis); mislukte kaart blijft op de muur
//
//  Spelers: 2 sterke (6A) + 2 zwakke (5B); Sterk-1 en Zwak-2 zijn edel-hunters.
//
//  Gebruik:  node tools/sim-potje.js [N] [verbose]   env: SIM_DOEL=200 KORTING=uit ...
// ============================================================
const fs = require("fs");
const path = require("path");

const dataCode = fs.readFileSync(path.join(__dirname, "..", "data.js"), "utf8");
let D = eval(dataCode + "\n;({KAARTEN:KAARTEN, TIER_EISEN:TIER_EISEN, EDELEN:EDELEN, BONUS_PER_TIER:BONUS_PER_TIER});");
const KAARTEN = D.KAARTEN;
const TIER_EISEN = D.TIER_EISEN;
const EDELEN = D.EDELEN;
let BONUS_PER_TIER = D.BONUS_PER_TIER;
if (process.env.SIM_SETBONUS === "uit") {
  BONUS_PER_TIER = {};
  Object.keys(D.BONUS_PER_TIER).forEach(function (t) {
    BONUS_PER_TIER[t] = D.BONUS_PER_TIER[t].filter(function (p) { return !(p[0] === 5 && p[1] === 10); });
  });
}
const appCode = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const DOEL_TIERS = eval("(" + appCode.match(/const DOEL_TIERS = (\{[\s\S]*?\});/)[1] + ")");

const DOEL = Number(process.env.SIM_DOEL || 150);
const TIERS = DOEL_TIERS[DOEL];
const DOEL_MAX = { 100: 1, 150: 2, 200: 4, 300: 6 }; // max aantal persoonlijke doelen per versie
const GRADES = ["3", "4", "5A", "5B", "5C", "6A", "6B", "6C", "7A", "7B"];
const gradeRank = {};
GRADES.forEach(function (g, i) { gradeRank[g] = i; });
const P_KAART = 0.75;
const DOEL_PUNTEN = process.env.SIM_DOELEN_UIT === "1" ? 0 : Number(process.env.SIM_DOEL_PUNTEN || 10);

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
const GRADE_OFFSET = Number(process.env.SIM_MAXGRADE_OFFSET || 0);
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
function tierBonus(tt, zwak) {
  let s = 0;
  Object.keys(BONUS_PER_TIER).forEach(function (t) {
    const n = tt[t] || 0;
    BONUS_PER_TIER[t].forEach(function (p) {
      if (n >= p[0]) {
        // set van 5 = +10 ALLEEN voor zwakke klimmers (<=5B); 6A krijgt dit niet
        if (p[0] === 5 && p[1] === 10 && !zwak) return;
        s += p[1];
      }
    });
  });
  return s;
}
function gap(e, holds) {
  return Object.keys(e.eisen).reduce(function (s, c) { return s + Math.max(0, e.eisen[c] - (holds[c] || 0)); }, 0);
}
function kaart(id) { return KAARTEN.find(function (x) { return x.id === id; }); }

// ---- persoonlijke doelen ladder (alleen <= 5B; elk +10 pt; max DOEL_MAX[doel]) ----
// Volgorde stuurt naar een edele: eerst holdkleur-doelen (3x zelfde kleur, dan 3+3 twee kleuren)
const PERS_DOELEN = [
  { id: "3x zelfde holdkleur", check: function (sp) { return Object.keys(sp.holds).some(function (c) { return sp.holds[c] >= 3; }); } },
  { id: "3+3 van twee holdkleuren (richting edele)", check: function (sp) { return Object.keys(sp.holds).filter(function (c) { return sp.holds[c] >= 3; }).length >= 2 || Object.keys(sp.holds).some(function (c) { return sp.holds[c] >= 4; }); } },
  { id: "3 kaarten totaal", check: function (sp) { return sp.verzameld.length >= 3; } },
  { id: "5x T1 kaarten", check: function (sp) { return (sp.perTier[1] || 0) >= 5; } },
  { id: "1x T2 kaart", check: function (sp) { return (sp.perTier[2] || 0) >= 1; } },
  { id: "8 kaarten totaal", check: function (sp) { return sp.verzameld.length >= 8; } },
];

function makeSpeler(naam, niveau, hunter) {
  const zwak = gradeRank[niveau] <= gradeRank["5B"];
  return {
    naam: naam, niveau: niveau, hunter: hunter, zwak: zwak,
    verzameld: [], perTier: {}, holds: {}, edelen: [],
    routesGeprobeerd: 0, routesGelukt: 0, mislukteKaarten: 0,
    doelIndex: 0, extraKorting: 0, doelenBehaald: 0, puntenBonus: 0,
    maxDoelen: zwak ? (DOEL_MAX[DOEL] || 0) : 0,
    totaal: function () {
      const kp = this.verzameld.reduce(function (s, id) { const k = kaart(id); return s + (k ? k.punten : 0); }, 0);
      return kp + tierBonus(this.perTier, this.zwak) + this.edelen.length * 30 + this.puntenBonus;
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
  const edelenInSpel = DOEL >= 150 ? EDELEN.slice().sort(function () { return rnd() - 0.5; }).slice(0, 5) : [];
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
      if (sp.zwak && sp.doelIndex < sp.maxDoelen) {
        const doel = PERS_DOELEN[sp.doelIndex % PERS_DOELEN.length];
        if (doel.check(sp)) {
          sp.doelenBehaald++;
          sp.doelIndex++;
          sp.puntenBonus += DOEL_PUNTEN;
          log.push("beurt " + beurt + ": " + sp.naam + " PERSOONLIJK DOEL '" + doel.id + "' → +" + DOEL_PUNTEN + " pt (" + sp.doelenBehaald + "/" + sp.maxDoelen + ")");
        }
      }
      const routesVol = Object.keys(k.routes).reduce(function (s, g) { return s + k.routes[g]; }, 0);
      const routes = effRoutes(k, sp.perTier, sp.extraKorting);
      if (routes.length < routesVol) {
        log.push("beurt " + beurt + ": " + sp.naam + " kaart " + k.id + ": " + routesVol + "→" + routes.length + " routes (korting -" + (routesVol - routes.length) + ")");
      }
      sp.extraKorting = 0;
      sp.routesGeprobeerd += routes.length;
      const ok = rnd() <= P_KAART;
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
        log.push("beurt " + beurt + ": " + sp.naam + " mist " + k.id + " (1 op 4)");
      }
      if (sp.totaal() >= DOEL) geindigd = true;
    }
    if (verbose) {
      console.log("beurt " + String(beurt).padStart(3) + " | " + spelers.map(function (s) { return s.naam.split(" ")[0] + "=" + s.totaal(); }).join("  "));
    }
  }
  const stand = spelers.slice().sort(function (a, b) { return b.totaal() - a.totaal(); });
  return { spelers: spelers, stand: stand, beurten: beurt, log: log };
}

// ---- run ----
const N = Number(process.argv[2] || 100);
const VERBOSE = process.argv[3] === "verbose";
console.log("=== Bouldor potje-sim: " + DOEL + "pt (" + TIERS.join("-") + "), 4 spelers: 2x 6A + 2x 5B ===");
console.log("Mechanics: tier-eisen | route-kortingen [KORTING=" + (KORTING_AAN ? "aan" : "UIT") + "] | set-bonus 5=+10 ALLEEN voor <=5B [SIM_SETBONUS=" + (process.env.SIM_SETBONUS === "uit" ? "UIT" : "aan") + "] | persoonlijke doelen: max " + (DOEL_MAX[DOEL] || 0) + " per 5B-klimmer, +" + DOEL_PUNTEN + " pt per doel (ladder stuurt naar edele) | edelen auto-claim (" + (DOEL >= 150 ? "5 in spel" : "geen") + ") | per kaart 75% kans. Sterk-1 en Zwak-2 = edel-hunters.\n");

if (VERBOSE) {
  console.log("--- potje #1 verbose ---");
  const g1 = speelPotje(1, true);
  console.log("\n--- log potje #1 ---");
  g1.log.forEach(function (l) { console.log(l); });
  console.log("\nEindstand potje #1:");
  g1.stand.forEach(function (s, i) {
    console.log((i + 1) + ". " + s.naam + " — " + s.totaal() + " pt | kaarten " + s.verzameld.length +
      " (T1:" + (s.perTier[1] || 0) + " T2:" + (s.perTier[2] || 0) + " T3:" + (s.perTier[3] || 0) + ")" +
      " | routes " + s.routesGelukt + "/" + s.routesGeprobeerd + " | mislukt " + s.mislukteKaarten +
      " | doelen " + s.doelenBehaald + "/" + s.maxDoelen + " (+" + s.puntenBonus + "pt) | edelen " + (s.edelen.join(",") || "-") +
      " | pt/route " + (s.routesGeprobeerd ? (s.totaal() / s.routesGeprobeerd).toFixed(2) : "-"));
  });
}

let winSterk = 0, winZwak = 0, totBeurten = 0;
let totDoelenZwak = 0, totEdelenHunter = 0, totEdelenNiet = 0;
let routesS = 0, routesZ = 0, ptS = 0, ptZ = 0, t3S = 0, t3Z = 0, setBonusZ = 0, setBonusS = 0;
for (let seed = 1; seed <= N; seed++) {
  const g = speelPotje(seed, false);
  const w = g.stand[0];
  if (w.niveau === "6A") winSterk++; else winZwak++;
  totBeurten += g.beurten;
  g.spelers.forEach(function (s) {
    const tb = tierBonus(s.perTier, s.zwak);
    if (s.niveau === "6A") { routesS += s.routesGeprobeerd; ptS += s.totaal(); t3S += (s.perTier[3] || 0); setBonusS += tb; }
    else { routesZ += s.routesGeprobeerd; ptZ += s.totaal(); t3Z += (s.perTier[3] || 0); totDoelenZwak += s.doelenBehaald; setBonusZ += tb; }
    if (s.hunter) totEdelenHunter += s.edelen.length; else totEdelenNiet += s.edelen.length;
  });
}
console.log("\n=== Aggregate over " + N + " potjes (" + DOEL + "pt, seed 1.." + N + ") ===");
console.log("Winnaar sterk (6A): " + winSterk + "x | zwak (5B): " + winZwak + "x  (" + (100 * winSterk / N).toFixed(0) + "% vs " + (100 * winZwak / N).toFixed(0) + "%)");
console.log("Gem. beurten per potje: " + (totBeurten / N).toFixed(1));
console.log("T3-kaarten gepakt: sterk " + (t3S / (2 * N)).toFixed(2) + " | zwak " + (t3Z / (2 * N)).toFixed(2) + " per speler");
console.log("Routes geprobeerd: sterk " + (routesS / (2 * N)).toFixed(1) + " | zwak " + (routesZ / (2 * N)).toFixed(1));
console.log("pt per route: sterk " + (ptS / routesS).toFixed(2) + " | zwak " + (ptZ / routesZ).toFixed(2));
console.log("Totaal pt: sterk " + (ptS / (2 * N)).toFixed(1) + " | zwak " + (ptZ / (2 * N)).toFixed(1));
console.log("Tier-bonus (incl. set 5=+10) totaal: sterk " + (setBonusS / (2 * N)).toFixed(1) + " | zwak " + (setBonusZ / (2 * N)).toFixed(1) + " per speler");
console.log("Persoonlijke doelen behaald per zwakke klimmer: " + (totDoelenZwak / (2 * N)).toFixed(2) + " (max " + (DOEL_MAX[DOEL] || 0) + ") → +" + (totDoelenZwak * DOEL_PUNTEN / (2 * N)).toFixed(1) + " pt bonus gem.");
console.log("Edelen: per edel-hunter " + (totEdelenHunter / N).toFixed(2) + " | per gewone speler " + (totEdelenNiet / (2 * N)).toFixed(2));
