#!/usr/bin/env node
/**
 * Build the Dartboard static site into site/ — no npm install needed (Node 20+ only).
 *
 *   node scripts/build-site.mjs            # catalogue from ../data/core (estate build) or GitHub main
 *   CATALOGUE_DIR=/path/to/emails node scripts/build-site.mjs
 *
 * 1. Reads the central catalogue's email index (index.json) plus any index-append-*.json rows not yet merged into it.
 *    Order of sources: $CATALOGUE_DIR → ../data/core/records/emails (the estate build clones this repo inside
 *    unclehowell/bucklerfamily-estate, so the catalogue of the same estate commit is beside it) → GitHub main.
 * 2. Builds the app's own database, site/data/dartboard-db.json (scripts/dartboard-db.mjs).
 * 3. Copies the page (site-src/) into site/.
 * Fails closed if no catalogue can be read (the previously published Dartboard stays live). A body the catalogue names but
 * config/institutions.json does not know is still drawn, under "Not yet in the register", and listed as a warning.
 */
import { readFile, writeFile, readdir, mkdir, cp, rm, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDb } from "./dartboard-db.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "site");
const RAW = "https://raw.githubusercontent.com/unclehowell/bucklerfamily-estate/main/data/core/records/emails";

async function localCatalogue(dir) {
  if (!dir || !existsSync(join(dir, "index.json"))) return null;
  const index = JSON.parse(await readFile(join(dir, "index.json"), "utf8"));
  const appends = [];
  for (const f of (await readdir(dir)).filter((f) => /^index-append-\d+\.json$/.test(f)).sort())
    appends.push(JSON.parse(await readFile(join(dir, f), "utf8")));
  return { index, appends, from: dir };
}

async function remoteCatalogue() {
  const get = async (u) => {
    const r = await fetch(u, { headers: { "user-agent": "cedwyn-dartboard-build" } });
    if (!r.ok) throw new Error(`${r.status} ${u}`);
    return r.json();
  };
  const index = await get(`${RAW}/index.json`);
  // index.parts is the last merged part; only higher-numbered append files can be pending. Probe from the next part.
  const appends = [];
  let misses = 0;
  for (let n = Math.max(1, (index.parts || 24) + 1); n < 400 && misses < 6; n++) {
    const r = await fetch(`${RAW}/index-append-${n}.json`, { headers: { "user-agent": "cedwyn-dartboard-build" } });
    if (r.ok) { appends.push(await r.json()); misses = 0; } else misses++;
  }
  return { index, appends, from: RAW };
}

const cat =
  (await localCatalogue(process.env.CATALOGUE_DIR)) ||
  (await localCatalogue(resolve(ROOT, "../data/core/records/emails"))) ||
  (await remoteCatalogue().catch((e) => {
    console.error(`[dartboard] catalogue unreadable: ${e.message}`);
    process.exit(1);
  }));

const rows = [...cat.index.records];
const have = new Set(rows.map((r) => r[10] || r[0]));
let appended = 0;
for (const a of cat.appends)
  for (const r of a.records || [])
    if (!have.has(r[10] || r[0])) { rows.push(r); have.add(r[10] || r[0]); appended++; }
const updated = [cat.index.updated, ...cat.appends.map((a) => a.updated)].filter(Boolean).sort().pop() || null;

const cfg = JSON.parse(await readFile(join(ROOT, "config/institutions.json"), "utf8"));
const db = buildDb(rows, cfg, {
  builtAt: new Date().toISOString(),
  catalogueUpdated: updated,
  catalogueCommit: process.env.CATALOGUE_COMMIT || null,
  source: cat.from.startsWith("http") ? "GitHub main" : "estate checkout",
});
if (db.excluded.unknownNames.length)
  console.warn(`[dartboard] add to config/institutions.json: ${db.excluded.unknownNames.join(" | ")}`);

await rm(OUT, { recursive: true, force: true });
await mkdir(join(OUT, "data"), { recursive: true });
await cp(join(ROOT, "site-src"), OUT, { recursive: true });
// the browser uses the same status rules as the build and the tests
await cp(join(ROOT, "scripts/dartboard-db.mjs"), join(OUT, "dartboard-db.js"));
await writeFile(join(OUT, "data/dartboard-db.json"), JSON.stringify(db));
const size = (await stat(join(OUT, "data/dartboard-db.json"))).size;
const events = db.bodies.reduce((n, b) => n + b.events.length, 0);
console.log(`[dartboard] ${cat.from}: ${rows.length} catalogue rows (${appended} from appends) → ${db.bodies.length} bodies, ${events} ramp events, latest email ${db.source.latestEmail}, ${(size / 1024).toFixed(0)} KB → site/`);
