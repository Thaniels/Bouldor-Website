#!/usr/bin/env node
// ============================================================
//  tools/analyse-kaarten.js — balans-analyse van de kaartdata
//  ------------------------------------------------------------
//  - per tier: verdeling punten vs routes/grades (makkelijk vs moeilijk)
//  - per tier: verdeling over holdkleuren
//  - per holdkleur: gem. punten / routes / max grade (zijn sommige
//    kleuren vaker op moeilijke/hoge-punten kaarten?)
//  - per tier x kleur: kruistabel
//  Gebruik:  node tools/analyse-kaarten.js
// ============================================================
const fs = require("fs");
const path = require("path");
const D = eval(fs.readFileSync(path.join(__dirname, "..", "data.js"), "utf8") +
  "\n;({KAARTEN:KAARTEN, TIER_GRADES:TIER_GRADES});");
const D2 = eval(fs.readFileSync(path.join(__dirname, "..", "data.js"), "utf8") +
  "\n;({EDELEN:EDELEN});");
const KAARTEN = D.KAARTEN;
const GRADES = ["3", "4", "5A", "5B", "5C", "6A", "6B", "6C", "7A", "7B"];
const rank = {};
GRADES.forEach((g, i) => (rank[g] = i));

function routesVan(k) {
  const r = [];
  Object.keys(k.routes).forEach((g) => { for (let i = 0; i < k.routes[g]; i++) r.push(g); });
  return r;
}
const nRoutes = (k) => routesVan(k).length;
const maxGrade = (k) => routesVan(k).reduce((m, g) => Math.max(m, rank[g]), 0);
const avgGrade = (k) => routesVan(k).reduce((s, g) => s + rank[g], 0) / nRoutes(k);

console.log("=== Per tier: punten vs routes vs grade ===");
console.log("tier | #k | punten: min/med/max | routes: gem/min/max | gem grade | max grade | pt/route gem");
for (let t = 1; t <= 5; t++) {
  const ks = KAARTEN.filter((k) => k.tier === t);
  const pts = ks.map((k) => k.punten).sort((a, b) => a - b);
  const med = pts[Math.floor(pts.length / 2)];
  const rs = ks.map(nRoutes);
  const gr = ks.map(maxGrade).sort((a, b) => a - b);
  console.log(
    "T" + t + "  | " + ks.length + " | " + pts[0] + "/" + med + "/" + pts[pts.length - 1] +
    " | " + (rs.reduce((a, b) => a + b, 0) / rs.length).toFixed(1) + " (" + Math.min(...rs) + "-" + Math.max(...rs) + ")" +
    " | " + ks.reduce((s, k) => s + avgGrade(k), 0) / ks.length === undefined ? "" : ""
  );
  // herbereken leesbaar
  const ag = ks.reduce((s, k) => s + avgGrade(k), 0) / ks.length;
  const mg = ks.reduce((s, k) => s + maxGrade(k), 0) / ks.length;
  const pr = ks.reduce((s, k) => s + k.punten / Math.max(1, nRoutes(k)), 0) / ks.length;
  console.log("      avg grade " + ag.toFixed(2) + " | gem max-grade " + mg.toFixed(2) + " (" + GRADES[gr[gr.length-1]] + " max) | pt/route " + pr.toFixed(2));
  // punten-buckets
  const buckets = {};
  ks.forEach((k) => { const b = k.punten; buckets[b] = (buckets[b] || 0) + 1; });
  console.log("      punten-verdeling: " + Object.keys(buckets).sort((a, b) => a - b).map((b) => b + "pt x" + buckets[b]).join(", "));
}

console.log("\n=== Per tier: holdkleur-verdeling ===");
const KLEUREN = ["Yellow", "Pink", "Orange", "Blue", "Purple", "Red", "Green", "White", "Black"];
for (let t = 1; t <= 5; t++) {
  const ks = KAARTEN.filter((k) => k.tier === t);
  const tel = {};
  KLEUREN.forEach((c) => (tel[c] = 0));
  ks.forEach((k) => tel[k.kleur]++);
  console.log("T" + t + " (" + ks.length + "): " + KLEUREN.map((c) => c + ":" + tel[c]).join("  "));
}

console.log("\n=== Per holdkleur (over alle tiers): hoe 'moeilijk' zijn kaarten van die kleur? ===");
console.log("kleur   | #k | gem pt | gem routes | gem max-grade | % van kaarten met >=30pt | % met >=2 routes van 6A+");
for (const c of KLEUREN) {
  const ks = KAARTEN.filter((k) => k.kleur === c);
  if (!ks.length) continue;
  const gemPt = ks.reduce((s, k) => s + k.punten, 0) / ks.length;
  const gemR = ks.reduce((s, k) => s + nRoutes(k), 0) / ks.length;
  const gemMg = ks.reduce((s, k) => s + maxGrade(k), 0) / ks.length;
  const hoog = ks.filter((k) => k.punten >= 30).length / ks.length * 100;
  const hard = ks.filter((k) => routesVan(k).filter((g) => rank[g] >= rank["6A"]).length >= 2).length / ks.length * 100;
  console.log(c.padEnd(7) + " | " + String(ks.length).padStart(3) + " | " + gemPt.toFixed(1).padStart(5) + " | " + gemR.toFixed(1).padStart(6) + " | " + gemMg.toFixed(2).padStart(10) + " (" + GRADES[Math.round(gemMg)] + ") | " + hoog.toFixed(0) + "% | " + hard.toFixed(0) + "%");
}

console.log("\n=== Kruistabel tier x kleur: aantal kaarten ===");
console.log("      " + KLEUREN.map((c) => c.slice(0, 3)).join(" "));
for (let t = 1; t <= 5; t++) {
  const rij = KLEUREN.map((c) => KAARTEN.filter((k) => k.tier === t && k.kleur === c).length);
  console.log("T" + t + "   " + rij.map((n) => String(n).padStart(3)).join(" "));
}

console.log("\n=== Extremen: duurste kaarten per tier (met kleur + routes) ===");
for (let t = 1; t <= 5; t++) {
  const ks = KAARTEN.filter((k) => k.tier === t).sort((a, b) => b.punten - a.punten).slice(0, 3);
  ks.forEach((k) => console.log("T" + t + " " + k.id + " " + k.punten + "pt " + k.kleur + " | " + routesVan(k).join(",")));
}

// ---- edele-eisen check ----
console.log("\n=== Edele-eisen (E1-E9): kleurverdeling & haalbaarheid ===");
const EDELEN = D2.EDELEN;
console.log("edele | eisen | #kaarten | #kleuren");
EDELEN.forEach((e) => {
  const tot = Object.values(e.eisen).reduce((a, b) => a + b, 0);
  console.log(e.id + " | " + Object.entries(e.eisen).map(([c, n]) => n + "x " + c).join(" + ") + " | " + tot + " | " + Object.keys(e.eisen).length);
});
const vraag = {};
KLEUREN.forEach((c) => (vraag[c] = { n: 0, som: 0 }));
EDELEN.forEach((e) => Object.entries(e.eisen).forEach(([c, n]) => { vraag[c].n++; vraag[c].som += n; }));
console.log("\nkleur | in #edelen | totaal kaarten gevraagd | beschikbaar (T1/T2/T3-5)");
KLEUREN.forEach((c) => {
  const ks = KAARTEN.filter((k) => k.kleur === c);
  console.log(c.padEnd(7) + " | " + vraag[c].n + " | " + vraag[c].som + " | " +
    ks.filter((k) => k.tier === 1).length + "/" + ks.filter((k) => k.tier === 2).length + "/" + ks.filter((k) => k.tier >= 3).length);
});
function mulberry32(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const res = {};
EDELEN.forEach((e) => (res[e.id] = { g0: 0, g2: 0 }));
for (let seed = 1; seed <= 2000; seed++) {
  const rnd = mulberry32(seed);
  const holds = {};
  for (let i = 0; i < 8; i++) { const k = KAARTEN[Math.floor(rnd() * KAARTEN.length)]; holds[k.kleur] = (holds[k.kleur] || 0) + 1; }
  EDELEN.forEach((e) => {
    const gap = Object.keys(e.eisen).reduce((s, c) => s + Math.max(0, e.eisen[c] - (holds[c] || 0)), 0);
    if (gap === 0) res[e.id].g0++;
    if (gap <= 2) res[e.id].g2++;
  });
}
console.log("\nedele | P(claim na 8 random kaarten) | P(binnen 2 kaarten) — 2000 random draws");
EDELEN.forEach((e) => console.log(e.id + " | " + (100 * res[e.id].g0 / 2000).toFixed(1) + "% | " + (100 * res[e.id].g2 / 2000).toFixed(1) + "%"));

// ---- check: is de holdkleur-verdeling binnen de HOOG-punten groep per tier gelijk? ----
console.log("\n=== Holdkleuren binnen de HOOGste punten per tier (gelijke verdeling?) ===");
for (let t = 1; t <= 5; t++) {
  const ks = KAARTEN.filter((k) => k.tier === t);
  const maxPt = Math.max(...ks.map((k) => k.punten));
  const hoog = ks.filter((k) => k.punten === maxPt);
  const tel = {}; KLEUREN.forEach((c) => (tel[c] = 0));
  hoog.forEach((k) => tel[k.kleur]++);
  const e = hoog.length / 9;
  const chi2 = KLEUREN.reduce((s, c) => s + (tel[c] - e) ** 2 / e, 0);
  console.log("T" + t + " " + maxPt + "pt x" + hoog.length + ": " + KLEUREN.map((c) => c.slice(0, 3) + ":" + tel[c]).join(" ") +
    "  | chi2=" + chi2.toFixed(2) + (chi2 > 15.5 ? " SIGNIFICANT" : " (niet significant = even verdeeld)"));
}
