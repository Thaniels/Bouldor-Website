#!/usr/bin/env node
// ============================================================
//  tools/sim-sweep.js — sweep over catch-up varianten (150pt potjes)
//  ------------------------------------------------------------
//  Draait tools/sim-potje.js N potjes per configuratie en print
//  de winverhouding sterk(6A) vs zwak(5B) + efficiëntie, zodat je ziet
//  vanaf welk punt persoonlijke doelen / korting het potje "eerlijk"
//  (≈50/50) maken voor de zwakkere klimmers.
//
//  Gebruik:  node tools/sim-sweep.js [NperConfig]
// ============================================================
const { execFileSync } = require("child_process");
const path = require("path");

const N = process.argv[2] || "40";
const SIM = path.join(__dirname, "sim-potje.js");

const configs = [
  { naam: "base (doel +1r, std doelen)", env: {} },
  { naam: "doel +2 routes", env: { SIM_DOEL_BONUS: "2" } },
  { naam: "doel +3 routes", env: { SIM_DOEL_BONUS: "3" } },
  { naam: "easy doelen, +1r", env: { SIM_DOELEN: "easy" } },
  { naam: "easy doelen, +2r", env: { SIM_DOELEN: "easy", SIM_DOEL_BONUS: "2" } },
  { naam: "doel = +5 pt (geen korting)", env: { SIM_DOEL_PUNTEN: "5" } },
  { naam: "start met 2 gratis kortingen", env: { SIM_START_KORTING: "2" } },
  { naam: "easy +2r + start 2", env: { SIM_DOELEN: "easy", SIM_DOEL_BONUS: "2", SIM_START_KORTING: "2" } },
  { naam: "doel = +10 pt, easy", env: { SIM_DOEL_PUNTEN: "10", SIM_DOELEN: "easy" } },
  { naam: "doel +5pt, easy, KORTING uit", env: { SIM_DOEL_PUNTEN: "5", SIM_DOELEN: "easy", KORTING: "uit" } },
  { naam: "5B mag 1 grade hoger (5C)", env: { SIM_MAXGRADE_OFFSET: "1" } },
  { naam: "5C-toegestaan + doel +5pt easy", env: { SIM_MAXGRADE_OFFSET: "1", SIM_DOEL_PUNTEN: "5", SIM_DOELEN: "easy" } },
  { naam: "5C-toegestaan + easy +2r + start2", env: { SIM_MAXGRADE_OFFSET: "1", SIM_DOELEN: "easy", SIM_DOEL_BONUS: "2", SIM_START_KORTING: "2" } },
  { naam: "korting UIT (referentie)", env: { KORTING: "uit" } },
];

console.log("config".padEnd(34) + " | win % sterk/zwak | beurten | pt/route sterk/zwak | doelen per zwak | totaal pt sterk/zwak");
for (const c of configs) {
  const out = execFileSync("node", [SIM, N], {
    env: Object.assign({}, process.env, c.env),
    encoding: "utf8",
  });
  const grab = (re) => {
    const m = out.match(re);
    return m ? m[1] : "?";
  };
  const win = grab(/Winnaar sterk \(6A\): (\d+)x \| zwak \(5B\): (\d+)x  \((\d+)% vs (\d+)%\)/);
  const winPct = out.match(/\((\d+)% vs (\d+)%\)/);
  const beurten = grab(/Gem\. beurten per potje: ([\d.]+)/);
  const ptr = grab(/pt per route: sterk ([\d.]+) \| zwak ([\d.]+)/);
  const doelen = grab(/Persoonlijke doelen behaald per zwakke klimmer: ([\d.]+)/);
  const tot = grab(/Totaal pt: sterk ([\d.]+) \| zwak ([\d.]+)/);
  console.log(
    c.naam.padEnd(34) + " | " +
    (winPct ? winPct[1] + "% / " + winPct[2] + "%" : "?").padEnd(15) + " | " +
    String(beurten).padEnd(7) + " | " +
    (ptr ? ptr.replace(" | ", "/") : "?").padEnd(18) + " | " +
    String(doelen).padEnd(14) + " | " +
    (tot ? tot.replace(" | ", "/") : "?")
  );
}
