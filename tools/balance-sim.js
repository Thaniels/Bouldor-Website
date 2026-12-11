#!/usr/bin/env node
// ============================================================
//  tools/balance-sim.js — balance-test over alle spelversies
//  ------------------------------------------------------------
//  Voor elk puntendoel (100/150/200/300) en de tiers daarbij:
//  simuleer een "greedy" speler op klimniveau X (max grade die
//  hij/zij top't): kies steeds de kaart met de meeste punten die
//  (a) in het spel zit, (b) ontgrendeld is volgens TIER_EISEN,
//  (c) waarvan alle routes te klimmen zijn (grade <= niveau).
//
//  Rapport: hoeveel kaarten nodig tot het doel, welke tiers
//  dominant zijn, punten per route per tier, en of zwakkere
//  klimmers uberhaupt het doel kunnen halen.
//
//  Gebruik:  node tools/balance-sim.js
// ============================================================
const fs = require("fs");
const path = require("path");

const dataCode = fs.readFileSync(path.join(__dirname, "..", "data.js"), "utf8");
const D = eval(dataCode + "\n;({KAARTEN:KAARTEN, DOEL_TIERS:null, TIER_EISEN:TIER_EISEN, TIER_GRADES:TIER_GRADES});");
const KAARTEN = D.KAARTEN;
const TIER_EISEN = D.TIER_EISEN;

// DOEL_TIERS uit app.js halen (alleen het object, niet de hele app eval'en)
const appCode = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const m = appCode.match(/const DOEL_TIERS = (\{[\s\S]*?\});/);
const DOEL_TIERS = eval("(" + m[1] + ")");

const GRADES = ["3", "4", "5A", "5B", "5C", "6A", "6B", "6C", "7A", "7B"];
const gradeRank = {};
GRADES.forEach(function (g, i) { gradeRank[g] = i; });

function climbbaar(k, niveau) {
  return Object.keys(k.routes).every(function (g) { return gradeRank[g] <= gradeRank[niveau]; });
}

function tierUnlocked(tier, collectedPerTier) {
  const eis = TIER_EISEN[tier];
  if (!eis) return true;
  return Object.keys(eis).every(function (t) { return (collectedPerTier[t] || 0) >= eis[t]; });
}

// Simulatie met strategie: "punten" (hoogste punten eerst) of "ontgrendel" (rush de siguiente tier)
function simuleer(doel, niveau, strategie) {
  const tiers = DOEL_TIERS[doel];
  const maxTier = Math.max.apply(null, tiers);
  const verzameld = [];
  const perTier = {};
  let punten = 0;
  let guard = 0;
  const tels = function () {
    const t = {};
    for (const id of verzameld) {
      const k = KAARTEN.find(function (x) { return x.id === id; });
      if (k) t[k.tier] = (t[k.tier] || 0) + 1;
    }
    return t;
  };
  while (punten < doel && guard++ < 500) {
    const t = tels();
    const kandidatures = KAARTEN.filter(function (k) {
      return tiers.includes(k.tier) && !verzameld.includes(k.id) &&
        tierUnlocked(k.tier, t) && climbbaar(k, niveau);
    });
    if (!kandidatures.length) break;
    let keus;
    if (strategie === "ontgrendel") {
      // als een hogere tier in het spel zit die nu nog locked is: pak de goedkoopste kaart die helpt ontgrendelen
      const lockedHigher = tiers.some(function (tn) { return tn > 0 && !tierUnlocked(tn, t) && KAARTEN.some(function (k) { return k.tier === tn && climbbaar(k, niveau); }); });
      if (lockedHigher) {
        // sorteer op: mayoría "nuttig" voor ontgrendelen = Kaart met minste routes (goedkoop), anders meeste punten
        kandidatures.sort(function (a, b) {
          const ra = Object.keys(a.routes).reduce(function (s, g) { return s + a.routes[g]; }, 0);
          const rb = Object.keys(b.routes).reduce(function (s, g) { return s + b.routes[g]; }, 0);
          return ra - rb || b.punten - a.punten;
        });
        keus = kandidatures[0];
      } else {
        kandidatures.sort(function (a, b) { return b.punten - a.punten; });
        keus = kandidatures[0];
      }
    } else {
      kandidatures.sort(function (a, b) { return b.punten - a.punten || (a.tier - b.tier); });
      keus = kandidatures[0];
    }
    verzameld.push(keus.id);
    punten += keus.punten;
    perTier[keus.tier] = (perTier[keus.tier] || 0) + 1;
  }
  return { ok: punten >= doel, kaarten: verzameld.length, punten: punten, perTier: perTier };
}

// maximaal haalbare punten in een versie (als je alles mag klimmen)
function maxPunten(doel, niveau) {
  const tiers = DOEL_TIERS[doel];
  return KAARTEN.filter(function (k) { return tiers.includes(k.tier) && climbbaar(k, niveau); })
    .reduce(function (s, k) { return s + k.punten; }, 0);
}

// ---- statische tier-stats ----
console.log("=== Tier-statistieken (uit data.js) ===");
console.log("tier | kaarten | totaal pt | gem pt | gem routes | pt/route");
for (let t = 1; t <= 5; t++) {
  const ks = KAARTEN.filter(function (k) { return k.tier === t; });
  const tot = ks.reduce(function (s, k) { return s + k.punten; }, 0);
  const routes = ks.reduce(function (s, k) { return s + Object.keys(k.routes).reduce(function (a, g) { return a + k.routes[g]; }, 0); }, 0);
  console.log(
    "T" + t + "   | " + String(ks.length).padStart(3) + "    | " + String(tot).padStart(5) +
    "     | " + (tot / ks.length).toFixed(1).padStart(5) + "  | " + (routes / ks.length).toFixed(1).padStart(5) +
    "     | " + (tot / routes).toFixed(2)
  );
}

// ---- simulatie per versie x klimniveau x strategie ----
const NIVEAUS = ["4", "5A", "5B", "5C", "6A", "6B", "6C", "7A", "7B"];
console.log("\n=== Simulatie per versie (doel) x klimniveau x strategie ===");
console.log("doel | niveau | strat    | haalbaar | #kaarten | punten | tier-verdeling | maxmogelijk");
for (const doel of Object.keys(DOEL_TIERS)) {
  for (const niveau of NIVEAUS) {
    for (const strat of ["punten", "ontgrendel"]) {
      const r = simuleer(Number(doel), niveau, strat);
      const verd = Object.keys(r.perTier).sort().map(function (t) { return "T" + t + ":" + r.perTier[t]; }).join(" ");
      console.log(
        String(doel).padStart(4) + " | " + niveau.padStart(3) + "  | " + strat.padEnd(8) + " | " + (r.ok ? "  JA  " : "  NEE ") +
        "  | " + String(r.kaarten).padStart(4) + "   | " + String(r.punten).padStart(3) + "  | " + verd +
        " | " + maxPunten(Number(doel), niveau)
      );
    }
  }
}

// ---- zwakkere klimmers in hogere versies ----
console.log("\n=== Zwakkere klimmers in hogere versies (strategie: ontgrendel) ===");
for (const doel of [150, 200, 300]) {
  for (const niveau of ["4", "5A", "5B", "5C"]) {
    const r = simuleer(doel, niveau, "ontgrendel");
    console.log("doel " + String(doel).padStart(3) + " | niveau " + niveau.padStart(3) + " | " +
      (r.ok ? "haalbaar in " + r.kaarten + " kaarten (" + r.punten + " pt)" : "ONHAALBAAR (max " + r.punten + " pt in " + r.kaarten + " kaarten; maxmogelijk=" + maxPunten(doel, niveau) + ")"));
  }
}
