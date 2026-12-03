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
const events = db.bodies.reduce((n, b) => n + b.events.length, 0);
const institutionSent = db.bodies.reduce((n, b) => n + b.sent, 0);
const institutionReceived = db.bodies.reduce((n, b) => n + b.recv, 0);
const uniqueRows = new Map();
for (const row of rows) { const key = row[10] || row[0]; if (!uniqueRows.has(key)) uniqueRows.set(key, row); }
const uniqueEmails = [...uniqueRows.values()].filter((row) => row[1] >= "2025-01-01" && row[1] <= "2027-12-31");
const sentEmails = uniqueEmails.filter((row) => row[2] === "s").length;
const receivedEmails = uniqueEmails.filter((row) => row[2] === "r").length;
const agentIndex = {
  schema: "dartboard-agent-index/1.0.0",
  title: "Disclosure Dartboard — Great House Farm / Tŷ Mawr",
  description: "Public, read-only correspondence and escalation metadata by institution. Email bodies and private addresses are not published.",
  generatedAt: db.built,
  catalogue: { repository: "unclehowell/bucklerfamily-estate", updated: db.source.updated, rows: db.source.rows, latestEmail: db.source.latestEmail },
  summary: { institutions: db.bodies.length, catalogueRows: db.source.rows, sentEmails: sentEmails, receivedEmails: receivedEmails, institutionEvents: events, institutionSent: institutionSent, institutionReceived: institutionReceived, groups: db.groups },
  resources: { database: "data/dartboard-db.json", openapi: "openapi.json", llms: "llms.txt", webmcp: "mcp.json" },
  institutions: db.bodies.map((b) => ({ name: b.name, short: b.short, type: b.type, group: b.group, regime: b.regime, first: b.first, last: b.last, sent: b.sent, received: b.recv, ramps: b.ramps.map((r) => ({ key: r.key, applicable: r.applicable })) })),
  excluded: db.excluded,
  interpretation: ["This is a public metadata snapshot, not a live inbox or current task register.", "An acknowledgement or automatic reply is not a substantive answer.", "A withdrawal is the requester’s closure of a line, not an institutional outcome.", "Statuses and statutory dates are triage aids; verify the complete source thread and applicable regime before acting.", "The board does not make findings about motive, wrongdoing, title or legal effect."]
};
const openapi = {
  openapi: "3.1.0",
  info: { title: "Disclosure Dartboard read-only API", version: "1.0.2", description: "Static JSON resources generated from the public email metadata catalogue. No write operations are exposed." },
  servers: [{ url: "https://bucklerfamily.estate/dartboard" }],
  paths: {
    "/agent-index.json": { get: { operationId: "getDartboardAgentIndex", summary: "Get the Dartboard machine index", responses: { "200": { description: "Machine-readable index", content: { "application/json": { schema: { type: "object" } } } } } } },
    "/data/dartboard-db.json": { get: { operationId: "getDartboardDatabase", summary: "Get the complete public Dartboard database", responses: { "200": { description: "Institution and correspondence metadata", content: { "application/json": { schema: { type: "object", required: ["schema", "source", "bodies", "ramps"], properties: { schema: { type: "string" }, source: { type: "object" }, bodies: { type: "array", items: { type: "object" } }, ramps: { type: "array", items: { type: "object" } } } } } } } } } }
  }
};
const webmcp = { schema: "cedwyn-webmcp-resource/1.0", name: "Disclosure Dartboard", host: "https://bucklerfamily.estate/", readOnly: true, database: "https://bucklerfamily.estate/dartboard/data/dartboard-db.json", agentIndex: "https://bucklerfamily.estate/dartboard/agent-index.json", tools: [{ name: "search_dartboard_correspondence", description: "Search public correspondence metadata by subject, institution, reference or date." }, { name: "get_dartboard_institution", description: "Read an institution’s public correspondence timeline and escalation metadata." }, { name: "read_case_public_resource", description: "Read the published Dartboard agent index, API schema or database." }], notes: ["WebMCP tools are registered by the site’s first-party agent-tools.js on browsers that expose document.modelContext.", "Fallback agents can fetch the static JSON resources directly.", "No email body, private address, attachment content or mailbox credential is exposed."] };
await writeFile(join(OUT, "agent-index.json"), JSON.stringify(agentIndex, null, 2) + "\n");
await writeFile(join(OUT, "openapi.json"), JSON.stringify(openapi, null, 2) + "\n");
await writeFile(join(OUT, "mcp.json"), JSON.stringify(webmcp, null, 2) + "\n");
await writeFile(join(OUT, "llms.txt"), ["# Disclosure Dartboard", "", "Public, read-only metadata about correspondence concerning Great House Farm (Tŷ Mawr), Llandough.", "", "## Machine-readable resources", "- Agent index: https://bucklerfamily.estate/dartboard/agent-index.json", "- Full database: https://bucklerfamily.estate/dartboard/data/dartboard-db.json", "- OpenAPI: https://bucklerfamily.estate/dartboard/openapi.json", "- WebMCP resource manifest: https://bucklerfamily.estate/dartboard/mcp.json", "", "## Agent access", "The central BucklerFamily.estate WebMCP bridge exposes search_dartboard_correspondence and get_dartboard_institution. Read-only fallback: fetch the JSON resources above.", "", "## Interpretation", "This is a dated metadata snapshot, not a live inbox or task register. An acknowledgement is not a substantive answer; a withdrawal is the requester’s closure of a line. Verify full source threads and legal regimes before acting. The board makes no findings about motive, wrongdoing, title or legal effect."].join("\n") + "\n");
const size = (await stat(join(OUT, "data/dartboard-db.json"))).size;
console.log("[dartboard] " + cat.from + ": " + rows.length + " catalogue rows (" + appended + " from appends) → " + db.bodies.length + " bodies, " + events + " institution events (" + sentEmails + " unique sent / " + receivedEmails + " unique received), latest email " + db.source.latestEmail + ", " + (size / 1024).toFixed(0) + " KB → site/");
