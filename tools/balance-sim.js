#!/usr/bin/env node
// ============================================================
//  tools/balance-sim.js — balance-test over alle spelversies
//  ------------------------------------------------------------
//  Voor elk puntendoel (100/150/200/300) en de tiers daarbij:
//  simuleer een "greedy" speler op klimniveau X (max grade die
//  hij/zij top't). Een kaart is te kiezen als die
//  (a) in het spel zit, (b) ontgrendeld is volgens TIER_EISEN
//  (tiers die niet in het spel zitten tellen niet mee),
//  (c) klimbaar is NADAT de route-korting is toegepast
//  (korting = floor(verzamelde kaarten van die tier / positie+1);
//  de laagste-grade routes vallen af en hoeven niet geklommen).
//
//  Score = kaartpunten + tier-bonussen (BONUS_PER_TIER) + 30 per
//  opgeëiste edele (E1-E9, eisen op holdkleuren) — zoals totaalPunten()
//  in app.js. Edelen worden automatisch opgeëist zodra de eisen gehaald zijn.
//
//  Strategieën:
//   punten     — meeste punten per kaart
//   ontgrendel — rush hogere tiers (goedkoopste kaart die ontgrendelt)
//   edel      — mik op de best haalbare edele (holdkleuren)
//   laag      — spam de laagste tier (maximale korting; zwakke-klimmer-tactiek)
//
//  Rapport: haalbaarheid, #kaarten, #routes geklommen, edelen,
//  dominante strategie per niveau, en de zwakke-klimmer tabel.
//
//  Gebruik:  node tools/balance-sim.js
// ============================================================
const fs = require("fs");
const path = require("path");

const dataCode = fs.readFileSync(path.join(__dirname, "..", "data.js"), "utf8");
const D = eval(dataCode + "\n;({KAARTEN:KAARTEN, TIER_EISEN:TIER_EISEN, TIER_GRADES:TIER_GRADES, EDELEN:EDELEN, BONUS_PER_TIER:BONUS_PER_TIER});");
const KAARTEN = D.KAARTEN;
const TIER_EISEN = D.TIER_EISEN;
const EDELEN = D.EDELEN;
const BONUS_PER_TIER = D.BONUS_PER_TIER;

// DOEL_TIERS uit app.js halen (alleen het object, niet de hele app eval'en)
const appCode = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
const m = appCode.match(/const DOEL_TIERS = (\{[\s\S]*?\});/);
const DOEL_TIERS = eval("(" + m[1] + ")");

const GRADES = ["3", "4", "5A", "5B", "5C", "6A", "6B", "6C", "7A", "7B"];
const gradeRank = {};
GRADES.forEach(function (g, i) { gradeRank[g] = i; });

// Zelfde regel als routeKorting() in app.js: deler = 1-based positie vanaf de laagste tier
function routeKorting(tier, tiers, collectedPerTier) {
  const gesorteerd = tiers.slice().sort(function (a, b) { return a - b; });
  const pos = gesorteerd.indexOf(tier);
  if (pos < 0) return 0;
  return Math.floor((collectedPerTier[tier] || 0) / (pos + 1));
}

// routes die echt geklommen moeten worden (laagste grades vallen af door korting)
function effectieveRoutes(k, tiers, collectedPerTier) {
  const routes = [];
  Object.keys(k.routes).forEach(function (g) {
    for (let i = 0; i < k.routes[g]; i++) routes.push(g);
  });
  const korting = Math.min(routeKorting(k.tier, tiers, collectedPerTier), routes.length);
  return routes
    .map(function (g, i) { return i; })
    .sort(function (a, b) { return gradeRank[routes[a]] - gradeRank[routes[b]]; })
    .slice(korting)
    .map(function (i) { return routes[i]; });
}

function klimbaarMetKorting(k, niveau, tiers, collectedPerTier) {
  return effectieveRoutes(k, tiers, collectedPerTier).every(function (g) { return gradeRank[g] <= gradeRank[niveau]; });
}

// Zelfde regel als tierVergrendeld() in app.js: eis over tier die niet in spel zit vervalt
function tierUnlocked(tier, collectedPerTier, tiers) {
  const eis = TIER_EISEN[tier];
  if (!eis) return true;
  return Object.keys(eis).every(function (t) {
    if (!tiers.includes(Number(t))) return true;
    return (collectedPerTier[t] || 0) >= eis[t];
  });
}

function tierBonusSay(tierTelling) {
  let totaal = 0;
  Object.keys(BONUS_PER_TIER).forEach(function (t) {
    const n = tierTelling[t] || 0;
    BONUS_PER_TIER[t].forEach(function (paar) { if (n >= paar[0]) totaal += paar[1]; });
  });
  return totaal;
}

// gap = hoeveel holdkleuren nog ontbreken voor een edele
function edeleGap(edele, holds) {
  return Object.keys(edele.eisen).reduce(function (s, kleur) {
    return s + Math.max(0, edele.eisen[kleur] - (holds[kleur] || 0));
  }, 0);
}

// Simulatie. Strategie: "punten" | "ontgrendel" | "edel" | "laag"
function simuleer(doel, niveau, strategie) {
  const tiers = DOEL_TIERS[doel];
  // net als in de app: geen edelen in de 100pt-versie
  const EDELEN_IN_SPEL = Number(doel) >= 150 ? EDELEN : [];
  const verzameld = [];
  const perTier = {};
  const holds = {};
  const edelenGehaald = [];
  let routesGeklommen = 0;
  let guard = 0;

  const tels = function () {
    const t = {};
    for (const id of verzameld) {
      const k = KAARTEN.find(function (x) { return x.id === id; });
      if (k) t[k.tier] = (t[k.tier] || 0) + 1;
    }
    return t;
  };
  const totaal = function () {
    const kp = verzameld.reduce(function (s, id) {
      const k = KAARTEN.find(function (x) { return x.id === id; });
      return s + (k ? k.punten : 0);
    }, 0);
    return kp + tierBonusSay(tels()) + edelenGehaald.length * 30;
  };

  while (totaal() < doel && guard++ < 500) {
    const t = tels();
    // edelen auto-opeisen zodra eisen gehaald
    EDELEN_IN_SPEL.forEach(function (e) {
      if (!edelenGehaald.includes(e.id) && edeleGap(e, holds) === 0) edelenGehaald.push(e.id);
    });
    const kandidatures = KAARTEN.filter(function (k) {
      return tiers.includes(k.tier) && !verzameld.includes(k.id) &&
        tierUnlocked(k.tier, t, tiers) && klimbaarMetKorting(k, niveau, tiers, t);
    });
    if (!kandidatures.length) break;

    let keus;
    if (strategie === "laag") {
      // zwakke-klimmer tactiek: pak uit de laagste tier in het spel (max korting)
      const laagste = Math.min.apply(null, tiers);
      const pool = kandidatures.filter(function (k) { return k.tier === laagste; });
      const bron = pool.length ? pool : kandidatures;
      bron.sort(function (a, b) { return b.punten - a.punten; });
      keus = bron[0];
    } else if (strategie === "edel") {
      // mik op de edele met de kleinste gap
      const open = EDELEN_IN_SPEL.filter(function (e) { return !edelenGehaald.includes(e.id); })
        .sort(function (a, b) { return edeleGap(a, holds) - edeleGap(b, holds); });
      const target = open[0];
      if (target && edeleGap(target, holds) <= 6) {
        kandidatures.sort(function (a, b) {
          const ha = Object.keys(target.eisen).includes(a.kleur) ? 1 : 0;
          const hb = Object.keys(target.eisen).includes(b.kleur) ? 1 : 0;
          return hb - ha || b.punten - a.punten;
        });
        keus = kandidatures[0];
      } else {
        kandidatures.sort(function (a, b) { return b.punten - a.punten; });
        keus = kandidatures[0];
      }
    } else if (strategie === "ontgrendel") {
      const lockedHigher = tiers.some(function (tn) {
        return !tierUnlocked(tn, t, tiers) &&
          KAARTEN.some(function (k) { return k.tier === tn && klimbaarMetKorting(k, niveau, tiers, t); });
      });
      if (lockedHigher) {
        kandidatures.sort(function (a, b) {
          const ra = effectieveRoutes(a, tiers, t).length;
          const rb = effectieveRoutes(b, tiers, t).length;
          return ra - rb || b.punten - a.punten;
        });
        keus = kandidatures[0];
      } else {
        kandidatures.sort(function (a, b) { return b.punten - a.punten; });
        keus = kandidatures[0];
      }
    } else {
      // "punten"
      kandidatures.sort(function (a, b) {
        return b.punten - a.punten ||
          effectieveRoutes(a, tiers, t).length - effectieveRoutes(b, tiers, t).length;
      });
      keus = kandidatures[0];
    }

    verzameld.push(keus.id);
    perTier[keus.tier] = (perTier[keus.tier] || 0) + 1;
    holds[keus.kleur] = (holds[keus.kleur] || 0) + 1;
    routesGeklommen += effectieveRoutes(keus, tiers, t).length;
  }

  const kaartPunten = verzameld.reduce(function (s, id) {
    const k = KAARTEN.find(function (x) { return x.id === id; });
    return s + (k ? k.punten : 0);
  }, 0);
  return {
    ok: totaal() >= doel,
    kaarten: verzameld.length,
    routes: routesGeklommen,
    kaartPunten: kaartPunten,
    bonus: tierBonusSay(tels()),
    edelen: edelenGehaald.length,
    totaal: totaal(),
    perTier: perTier,
  };
}

// maximaal haalbare kaartpunten in een versie (als je alles mag klimmen)
function maxPunten(doel, niveau) {
  const tiers = DOEL_TIERS[doel];
  return KAARTEN.filter(function (k) { return tiers.includes(k.tier) && klimbaarMetKorting(k, niveau, DOEL_TIERS[doel], {}); })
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
const STRATS = ["punten", "ontgrendel", "edel", "laag"];
console.log("\n=== Simulatie per versie (doel) x klimniveau x strategie (incl. korting + edelen + tierbonus) ===");
console.log("doel | niveau | strat    | haalbaar | #kaarten | #routes | kaartpt | bonus | edelen | totaal | tier-verdeling");
const results = {};
for (const doel of Object.keys(DOEL_TIERS)) {
  for (const niveau of NIVEAUS) {
    for (const strat of STRATS) {
      const r = simuleer(Number(doel), niveau, strat);
      results[doel + "|" + niveau + "|" + strat] = r;
      const verd = Object.keys(r.perTier).sort().map(function (t) { return "T" + t + ":" + r.perTier[t]; }).join(" ");
      console.log(
        String(doel).padStart(4) + " | " + niveau.padStart(3) + "  | " + strat.padEnd(8) + " | " + (r.ok ? "  JA  " : "  NEE ") +
        "  | " + String(r.kaarten).padStart(4) + "   | " + String(r.routes).padStart(4) + "    | " + String(r.kaartPunten).padStart(5) +
        "  | " + String(r.bonus).padStart(4) + "  | " + r.edelen + "     | " + String(r.totaal).padStart(4) + "  | " + verd
      );
    }
  }
}

// ---- dominante strategie per (doel, niveau): wie haalt het doel met de minste routes? ----
console.log("\n=== Dominante strategie per doel x niveau (beste = minste routes geklommen bij haalbaar) ===");
console.log("doel | niveau | winnaar strat | routes | kaarten | edelen | totaal | (alle haalbare strats: routes)");
for (const doel of Object.keys(DOEL_TIERS)) {
  for (const niveau of NIVEAUS) {
    const haalbaar = STRATS.map(function (s) { return results[doel + "|" + niveau + "|" + s]; })
      .filter(function (r) { return r.ok; });
    if (!haalbaar.length) {
      console.log(String(doel).padStart(4) + " | " + niveau.padStart(3) + "  | ONHAALBAAR voor alle strategieën");
      continue;
    }
    haalbaar.sort(function (a, b) { return a.routes - b.routes || a.kaarten - b.kaarten; });
    const winnaar = STRATS[STRATS.map(function (s) { return results[doel + "|" + niveau + "|" + s]; }).indexOf(haalbaar[0])];
    const alle = STRATS.map(function (s) {
      const r = results[doel + "|" + niveau + "|" + s];
      return s + ":" + (r.ok ? r.routes + "r" : "Nee");
    }).join("  ");
    console.log(
      String(doel).padStart(4) + " | " + niveau.padStart(3) + "  | " + winnaar.padEnd(10) +
      " | " + String(haalbaar[0].routes).padStart(4) + "  | " + String(haalbaar[0].kaarten).padStart(4) +
      "  | " + haalbaar[0].edelen + "     | " + String(haalbaar[0].totaal).padStart(4) + "  | " + alle
    );
  }
}

// ---- zwakkere klimmers ----
console.log("\n=== Zwakkere klimmers (niveau 4 t/m 5C) — alle strategieën ===");
for (const doel of [100, 150, 200, 300]) {
  for (const niveau of ["4", "5A", "5B", "5C"]) {
    const regels = STRATS.map(function (s) {
      const r = results[doel + "|" + niveau + "|" + s];
      return s + "=" + (r.ok ? r.routes + "r/" + r.kaarten + "k/" + r.totaal + "pt" : "Nee(" + r.totaal + "pt)");
    }).join("  ");
    console.log("doel " + String(doel).padStart(3) + " | niveau " + niveau.padStart(3) + " | " + regels);
  }
}
