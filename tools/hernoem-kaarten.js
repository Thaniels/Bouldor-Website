#!/usr/bin/env node
// ============================================================
//  tools/hernoem-kaarten.js — GIMP-export hernoemen naar kaarten/
//  ------------------------------------------------------------
//  Zet bestanden als "Bouldor Card Tier 1 card 07 of 36.png"
//  (in willekeurige submappen) om naar kaarten/T1-07.png.
//
//  Gebruik:  node tools/hernoem-kaarten.js <bronmap>
//  bijv.:    node tools/hernoem-kaarten.js "C:\pad\naar\Bouldor cards"
// ============================================================
const fs = require("fs");
const path = require("path");

const bron = process.argv[2];
if (!bron || !fs.existsSync(bron)) {
  console.error("Gebruik: node tools/hernoem-kaarten.js <bronmap>");
  process.exit(1);
}

const doel = path.join(__dirname, "..", "kaarten");
fs.mkdirSync(doel, { recursive: true });

let n = 0;
function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) { scan(p); continue; }
    const mt = entry.name.match(/Tier\s+(\d+)\s+card\s+(\d+)\s+of\s+\d+/i);
    const mn = entry.name.match(/Noble\s+card\s+(\d+)\s+of\s+\d+/i);
    let id = null;
    if (mt) id = "T" + mt[1] + "-" + String(parseInt(mt[2], 10)).padStart(2, "0");
    else if (mn) id = "E" + parseInt(mn[1], 10);
    if (!id) { console.warn("sla over (geen kaartnaam):", entry.name); continue; }
    fs.copyFileSync(p, path.join(doel, id + ".png"));
    n++;
  }
}
scan(bron);
console.log(n + " kaarten -> kaarten/<id>.png");
