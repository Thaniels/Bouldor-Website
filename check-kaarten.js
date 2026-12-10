#!/usr/bin/env node
// ============================================================
//  check-kaarten.js — controleert de koppeling data.js <-> kaarten/
//  ------------------------------------------------------------
//  - elk kaart-id uit data.js (T1-01 ... T5-18) moet een bestand
//    kaarten/<id>.png hebben            → anders: WAARSCHUWING
//  - elk bestand in kaarten/ moet bij een bestaand id horen
//                                           → anders: FOUT (exit 1)
//  Gebruik:  node check-kaarten.js
// ============================================================
const fs = require("fs");
const path = require("path");

const root = __dirname;
const dataCode = fs.readFileSync(path.join(root, "data.js"), "utf8");
const KAARTEN = eval(dataCode + "\n;KAARTEN;");
const EDELEN = eval(dataCode + "\n;EDELEN;");
const ids = KAARTEN.map(function (k) { return k.id; }).concat(EDELEN.map(function (e) { return e.id; }));

const dir = path.join(root, "kaarten");
const files = fs.existsSync(dir)
  ? fs.readdirSync(dir).filter(function (f) { return /\.(png|webp|jpe?g)$/i.test(f); })
  : [];
const fileIds = files.map(function (f) { return f.replace(/\.(png|webp|jpe?g)$/i, ""); });

const idSet = new Set(ids);
const orphans = fileIds.filter(function (f) { return !idSet.has(f); });
const have = new Set(fileIds.map(function (f) { return f.toLowerCase(); }));
const missing = ids.filter(function (id) { return !have.has(id.toLowerCase()); });

console.log("Kaarten in data.js :", ids.length);
console.log("Bestanden in kaarten/:", files.length);
if (orphans.length) console.error("ORPHAN (bestand zonder kaart-id):", orphans.join(", "));
if (missing.length) console.warn("Nog geen afbeelding voor:", missing.join(", "));

if (orphans.length) {
  console.error("FOUT: orphan-bestanden gevonden");
  process.exit(1);
}
console.log(missing.length ? "OK (met waarschuwingen)" : "Alles gekoppeld ✔");
