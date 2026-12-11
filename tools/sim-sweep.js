#!/usr/bin/env node
// ============================================================
//  tools/sim-sweep.js — sweep over catch-up varianten
//  ------------------------------------------------------------
//  Draait tools/sim-potje.js N potjes per configuratie en print de
//  winverhouding sterk(6A) vs zwak(5B). Env per config: SIM_DOEL,
//  KORTING=uit, SIM_SETBONUS=uit, SIM_DOELEN_UIT=1, SIM_DOEL_PUNTEN=x,
//  SIM_MAXGRADE_OFFSET=1
//
//  Gebruik:  node tools/sim-sweep.js [NperConfig]
// ============================================================
const { execFileSync } = require("child_process");
const path = require("path");

const N = process.argv[2] || "60";
const SIM = path.join(__dirname, "sim-potje.js");

const configs = [
  { naam: "150pt base (2 doelen x+10, set5, korting)", env: {} },
  { naam: "150pt zonder set-bonus 5=+10", env: { SIM_SETBONUS: "uit" } },
  { naam: "150pt zonder persoonlijke doelen", env: { SIM_DOELEN_UIT: "1" } },
  { naam: "150pt doelen +20 pt", env: { SIM_DOEL_PUNTEN: "20" } },
  { naam: "150pt set5 uit + doelen uit (kale basis)", env: { SIM_SETBONUS: "uit", SIM_DOELEN_UIT: "1" } },
  { naam: "150pt 5B mag 5C (offset 1)", env: { SIM_MAXGRADE_OFFSET: "1" } },
  { naam: "150pt KORTING uit", env: { KORTING: "uit" } },
  { naam: "200pt base (4 doelen x+10, T1-T4)", env: { SIM_DOEL: "200" } },
  { naam: "200pt zonder doelen", env: { SIM_DOEL: "200", SIM_DOELEN_UIT: "1" } },
];

console.log("config".padEnd(44) + " | win% S/Z | beurten | pt/route S/Z | setbonus Z | doelen/zwak | edelen/hunter");
for (const c of configs) {
  const out = execFileSync("node", [SIM, N], {
    env: Object.assign({}, process.env, c.env),
    encoding: "utf8",
  });
  const grab1 = (re) => { const m = out.match(re); return m ? m[1] : "?"; };
  const winPct = out.match(/\((\d+)% vs (\d+)%\)/);
  console.log(
    c.naam.padEnd(44) + " | " +
    (winPct ? (winPct[1] + "/" + winPct[2]).padEnd(8) : "?").padEnd(10) + " | " +
    String(grab1(/Gem\. beurten per potje: ([\d.]+)/)).padEnd(7) + " | " +
    (() => { const m = out.match(/pt per route: sterk ([\d.]+) \| zwak ([\d.]+)/); return m ? (m[1] + "/" + m[2]) : "?"; })().padEnd(12) + " | " +
    (() => { const m = out.match(/Tier-bonus \(incl\. set 5=\+10\) totaal: sterk [\d.]+ \| zwak ([\d.]+)/); return m ? m[1] : "?"; })().padEnd(10) + " | " +
    String(grab1(/Persoonlijke doelen behaald per zwakke klimmer: ([\d.]+)/)).padEnd(12) + " | " +
    String(grab1(/Edelen: per edel-hunter ([\d.]+)/))
  );
}
