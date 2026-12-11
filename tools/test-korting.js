// Smoke-test voor de route-korting (discount) + tier-eisen die niet meedoen.
// Draait in node met een minimale DOM-stub:  node tools/test-korting.js
"use strict";
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");

// ---- minimale browser-stub ----
function mkEl() {
  return {
    innerHTML: "",
    classList: { add() {}, remove() {}, toggle() {} },
    style: {},
    addEventListener() {},
    remove() {},
    appendChild() {},
    setAttribute() {},
    getContext() { return null; },
  };
}
const els = {};
const sandbox = {
  console,
  localStorage: {
    _d: {},
    getItem(k) { return this._d[k] || null; },
    setItem(k, v) { this._d[k] = String(v); },
    removeItem(k) { delete this._d[k]; },
  },
  document: {
    getElementById(id) { return (els[id] = els[id] || mkEl()); },
    querySelector() { return mkEl(); },
    createElement() { return mkEl(); },
  },
  navigator: {},
  confirm() { return true; },
  alert() {},
  setTimeout() { return 0; },
  setInterval() { return 0; },
  clearInterval() {},
  clearTimeout() {},
  requestAnimationFrame() { return 0; },
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(root, "data.js"), "utf8"), sandbox, { filename: "data.js" });
vm.runInContext(fs.readFileSync(path.join(root, "app.js"), "utf8"), sandbox, { filename: "app.js" });

// const/let-bovenaan in de scripts hangen niet aan het sandbox-object;
// lees/schrijf ze via evaluaties in de context zelf.
const run = (expr) => vm.runInContext(expr, sandbox);

let mislukt = 0;
function check(naam, cond, extra) {
  if (cond) console.log("  ✔ " + naam);
  else { mislukt++; console.log("  ✘ " + naam + (extra !== undefined ? "  -> " + extra : "")); }
}
function zetSpel(tiers, verzameldIds) {
  run(`staat.spelGestart = true; staat.speler = "Test"; staat.tab = "klim";
        staat.tiers = ${JSON.stringify(tiers)}; staat.verzameld = ${JSON.stringify(verzameldIds)};
        staat.huidig = null;`);
}
function idsVanTier(tier, n) {
  return run(`KAARTEN.filter(k => k.tier === ${tier}).map(k => k.id).slice(0, ${n})`);
}

console.log("== 1. routeKorting: delers per positie in het spel ==");
// 150pt-versie: tiers [1,2,3] -> T1=laagste(deler 1), T2=tweede-laagste(2), T3=hoogste(4)
zetSpel([1, 2, 3], idsVanTier(1, 5).concat(idsVanTier(2, 4)).concat(idsVanTier(3, 8)));
check("T1 (laagste) met 5 kaarten -> 5 kortingen (deler 1)", run("routeKorting(1)") === 5, run("routeKorting(1)"));
check("T2 (tweede-laagste) met 4 kaarten -> 2 kortingen (deler 2)", run("routeKorting(2)") === 2, run("routeKorting(2)"));
check("T3 (3e-laagste in 3-tier spel) met 8 kaarten -> 2 kortingen (deler 3)", run("routeKorting(3)") === 2, run("routeKorting(3)"));

// 300pt-versie: tiers [2,3,4,5] -> T2=laagste(1), T3=2, T4=een-na-hoogste(3), T5=hoogste(4)
zetSpel([2, 3, 4, 5], idsVanTier(2, 3).concat(idsVanTier(3, 5)).concat(idsVanTier(4, 7)).concat(idsVanTier(5, 9)));
check("300-versie T2 (laagste) met 3 kaarten -> 3 (deler 1)", run("routeKorting(2)") === 3, run("routeKorting(2)"));
check("300-versie T3 met 5 kaarten -> 2 (deler 2)", run("routeKorting(3)") === 2, run("routeKorting(3)"));
check("300-versie T4 met 7 kaarten -> 2 (deler 3)", run("routeKorting(4)") === 2, run("routeKorting(4)"));
check("300-versie T5 met 9 kaarten -> 2 (deler 4)", run("routeKorting(5)") === 2, run("routeKorting(5)"));
// geen overdracht: T1-kaarten geven geen korting op T2-kaarten
zetSpel([1, 2], idsVanTier(1, 10));
check("alleen T1-kaarten -> T2 krijgt 0 korting (geen overdracht)", run("routeKorting(2)") === 0, run("routeKorting(2)"));

// 100pt-versie: tiers [1,2] -> deler = positie+1: T1=1, T2=2
zetSpel([1, 2], idsVanTier(1, 3).concat(idsVanTier(2, 4)));
check("100-versie T1 met 3 kaarten -> 3 (deler 1)", run("routeKorting(1)") === 3, run("routeKorting(1)"));
check("100-versie T2 met 4 kaarten -> 2 (deler 2)", run("routeKorting(2)") === 2, run("routeKorting(2)"));
// 200pt-versie: tiers [1,2,3,4] -> delers 1,2,3,4
zetSpel([1, 2, 3, 4], idsVanTier(1, 2).concat(idsVanTier(2, 4)).concat(idsVanTier(3, 9)).concat(idsVanTier(4, 8)));
check("200-versie T3 met 9 kaarten -> 3 (deler 3)", run("routeKorting(3)") === 3, run("routeKorting(3)"));
check("200-versie T4 met 8 kaarten -> 2 (deler 4)", run("routeKorting(4)") === 2, run("routeKorting(4)"));

console.log("== 2. tierVergrendeld negeert tiers die niet in het spel zitten ==");
zetSpel([2, 3, 4, 5], []);
check("300-versie: T2 vrij zonder kaarten (T1-eis vervalt)", run("tierVergrendeld(2)") === false);
check("300-versie: T3 nog geblokkeerd (3x T2 nodig)", run("tierVergrendeld(3)") === true);
zetSpel([2, 3, 4, 5], idsVanTier(2, 3));
check("300-versie: met 3x T2 -> T3 vrij", run("tierVergrendeld(3)") === false);
zetSpel([1, 2, 3], []);
check("150-versie: T2 geblokkeerd zonder T1-kaarten", run("tierVergrendeld(2)") === true);
zetSpel([1, 2, 3], idsVanTier(1, 3));
check("150-versie: met 3x T1 -> T2 vrij", run("tierVergrendeld(2)") === false);

console.log("== 3. beginKaart: laagste grades worden korting (auto-top) ==");
zetSpel([1, 2, 3], idsVanTier(1, 3).concat(idsVanTier(2, 4))); // 3x T1 (ontgrendelt T2) + 4x T2 -> T2-kaart krijgt 2 kortingen
const doelId = run(`KAARTEN.find(k => k.tier === 2).id`);
run(`beginKaart(${JSON.stringify(doelId)})`);
check("huidig gezet op " + doelId, run("staat.huidig && staat.huidig.id") === doelId);
check("korting = 2 routes", run("staat.huidig.korting.length") === 2, run("JSON.stringify(staat.huidig.korting)"));
const gradeCheck = run(`(() => {
  const h = staat.huidig;
  const gesorteerd = h.routes.map((g,i)=>i).sort((a,b)=>GRADEN.indexOf(h.routes[a])-GRADEN.indexOf(h.routes[b]));
  return JSON.stringify(h.korting) === JSON.stringify(gesorteerd.slice(0, h.korting.length));
})()`);
check("korting treft precies de laagste-grade routes", gradeCheck === true, gradeCheck);
check("gekorte routes staan op [\"top\"]", run(`staat.huidig.korting.every(i => staat.huidig.pogingen[i].join() === "top")`) === true);
check("niet-gekorte routes zijn leeg", run(`staat.huidig.routes.every((_,i) => staat.huidig.korting.indexOf(i) >= 0 || staat.huidig.pogingen[i].length === 0)`) === true);

console.log("== 4. renderKlim toont 'korting' op gekorte routes ==");
const html = run(`renderKlim()`);
const aantalKorting = (html.match(/korting/g) || []).length;
check("klim-scherm bevat 2x 'korting'", aantalKorting === 2, "aantal=" + aantalKorting);
check("knoppen van gekorte routes zijn disabled", (html.match(/disabled/g) || []).length >= 4, "disabled=" + (html.match(/disabled/g) || []).length);

console.log("== 5. stapelen: meer kaarten -> meer korting (gemaximaliseerd op #routes) ==");
zetSpel([1, 2, 3], idsVanTier(1, 6)); // 6x T1 -> T1-kaart: min(6, #routes) kortingen
const t1Id = run(`KAARTEN.find(k => k.tier === 1).id`);
run(`beginKaart(${JSON.stringify(t1Id)})`);
const maxKorting = run("Math.min(6, staat.huidig.routes.length)");
check("6x T1 -> korting gemaximaliseerd op " + maxKorting + " routes", run("staat.huidig.korting.length") === maxKorting, run("staat.huidig.korting.length"));

console.log("== 6. geen korting zonder kaarten van die tier ==");
zetSpel([1, 2, 3], idsVanTier(1, 3)); // alleen T1 verzameld; T2 is nu vrij maar heeft 0 eigen kaarten
const t2Id = run(`KAARTEN.find(k => k.tier === 2).id`);
run(`beginKaart(${JSON.stringify(t2Id)})`);
check("T2-kaart met 0x T2 verzameld -> 0 korting", run("staat.huidig.korting.length") === 0, run("staat.huidig.korting.length"));

console.log("== 7. Edelen: niet in de 100pt-versie, wel vanaf 150pt ==");
zetSpel([1, 2], []);
run(`staat.puntendoel = 100; staat.edelen = ["E1"]; staat.edelenGehaald = ["E1"];`);
check("100pt: edelenToegestaan() = false", run("edelenToegestaan()") === false);
check("100pt: edelenInSpel() leeg", run("edelenInSpel().length") === 0);
check("100pt: edelePunten() = 0 ondanks gehaalde edele", run("edelePunten()") === 0);
run(`opeisenEdele("E2")`);
check("100pt: opeisenEdele geblokkeerd", run("staat.edelenGehaald.includes('E2')") === false);
run(`staat.puntendoel = 150; staat.edelen = ["E1"]; staat.edelenGehaald = ["E1"];`);
check("150pt: edelenToegestaan() = true", run("edelenToegestaan()") === true);
check("150pt: edelenInSpel() = [E1]", run("JSON.stringify(edelenInSpel())") === '["E1"]');
check("150pt: edelePunten() = 30", run("edelePunten()") === 30);
run(`zetDoel(100)`);
check("zetDoel(100) wist edelen + edelenGehaald", run("staat.edelen.length === 0 && staat.edelenGehaald.length === 0") === true);

console.log("== 8. Edelen automatisch opeisen (zoals Splendor) ==");
zetSpel([1, 2, 3], []);
run(`staat.puntendoel = 150; staat.edelen = ["E1"]; staat.edelenGehaald = [];
      const n = {};
      staat.verzameld = KAARTEN.filter(function (k) {
        n[k.kleur] = (n[k.kleur] || 0) + 1;
        return (k.kleur === "Yellow" && n[k.kleur] <= 3) || (k.kleur === "Red" && n[k.kleur] <= 3) || (k.kleur === "Green" && n[k.kleur] <= 3);
      }).map(function (k) { return k.id; });`);
check("E1-eisen behaald (3x Yellow, 3x Red, 3x Green)", run("edelenEisenBehaald(EDELEN.find(function (e) { return e.id === 'E1'; }))") === true);
check("vóór autoOpeisen: nog niet opgeëist", run("staat.edelenGehaald.length") === 0);
run("autoOpeisenEdelen()");
check("E1 automatisch opgeëist", run("staat.edelenGehaald.includes('E1')") === true);
check("edelePunten() = 30", run("edelePunten()") === 30);
check("tweede aanroep doet niets (al opgeëist)", run("autoOpeisenEdelen()") === 0);
run(`staat.puntendoel = 100;`);
check("100pt: autoOpeisenEdelen() geblokkeerd (retourneert 0)", run("autoOpeisenEdelen()") === 0);

console.log("== 9. NiveauMax5B: lock in T1-2, T3+ geblokkeerd, set-5 alleen voor 5B ==");
zetSpel([1, 2, 3], []);
run(`staat.puntendoel = 150; staat.niveauMax5B = false; staat.tiers = [1,2,3]; staat.huidig = null;`);
check("standaard: niveauMax5B = false", run("staat.niveauMax5B") === false);
run(`wisselNiveauMax5B(true)`);
check("aanvinken -> tiers gelocked op [1,2]", run("JSON.stringify(staat.tiers)") === "[1,2]");
run(`wisselTier(3)`);
check("wisselTier(3) geblokkeerd", run("staat.tiers.includes(3)") === false);
run(`zetDoel(300)`);
check("zetDoel(300) houdt tiers [1,2] (geen T3+)", run("JSON.stringify(staat.tiers)") === "[1,2]");
const t3id = run(`KAARTEN.find(k => k.tier === 3).id`);
run(`beginKaart(${JSON.stringify(t3id)})`);
check("beginKaart T3-kaart geblokkeerd voor 5B", run("staat.huidig === null") === true);
const t1id = run(`KAARTEN.find(k => k.tier === 1).id`);
run(`beginKaart(${JSON.stringify(t1id)})`);
check("beginKaart T1-kaart wél toegestaan", run("staat.huidig !== null && staat.huidig.id") === t1id);
// set-5 bonus: 5 T1 kaarten -> zonder vlag 5pt ([3,5]), mét vlag +10 = 15pt
run(`staat.huidig = null; staat.niveauMax5B = false; staat.verzameld = KAARTEN.filter(k => k.tier === 1).map(k => k.id).slice(0, 5);`);
check("5x T1 zonder 5B-vlag: tierBonus = 5 (geen set-5)", run("tierBonus()") === 5);
run(`staat.niveauMax5B = true;`);
check("5x T1 mét 5B-vlag: tierBonus = 15 (set-5 +10 erbij)", run("tierBonus()") === 15);
run(`zetDoel(150)`); // puntendoel terugzetten (zat op 300)
run(`wisselNiveauMax5B(false)`);
check("uitvinken -> tiers terug naar DOEL_TIERS[150]", run("JSON.stringify(staat.tiers)") === "[1,2,3]");
check("5x T1 zonder vlag opnieuw: tierBonus = 5", run("tierBonus()") === 5);

console.log(mislukt === 0 ? "\nALLE TESTS GESLAAGD ✔" : "\n" + mislukt + " TEST(S) MISLUKT ✘");
process.exit(mislukt === 0 ? 0 : 1);
