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
const version = (await readFile(join(ROOT, ".version"), "utf8")).trim();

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
  resources: { database: "data/dartboard-db.json", apiSpec: "api-spec.json", openapi: "openapi.json", agentSitemap: "agent-sitemap.json", llms: "llms.txt", webmcp: "mcp.json" },
  institutions: db.bodies.map((b) => ({ name: b.name, short: b.short, type: b.type, group: b.group, regime: b.regime, first: b.first, last: b.last, sent: b.sent, received: b.recv, ramps: b.ramps.map((r) => ({ key: r.key, applicable: r.applicable })) })),
  excluded: db.excluded,
  interpretation: ["This is a public metadata snapshot, not a live inbox or current task register.", "An acknowledgement or automatic reply is not a substantive answer.", "A withdrawal is the requester’s closure of a line, not an institutional outcome.", "Statuses and statutory dates are triage aids; verify the complete source thread and applicable regime before acting.", "The board does not make findings about motive, wrongdoing, title or legal effect."]
};
const openapi = {
  openapi: "3.1.0",
  info: {
    title: "Disclosure Dartboard read-only API",
    version,
    description: "Static JSON resources generated from the public email metadata catalogue. All operations are read-only."
  },
  servers: [{ url: "https://bucklerfamily.estate/dartboard" }],
  paths: {
    "/agent-index.json": {
      get: {
        operationId: "getDartboardAgentIndex",
        summary: "Get the Dartboard machine index",
        responses: { "200": { description: "Machine-readable institution index and freshness metadata", content: { "application/json": { schema: { type: "object" } } } } }
      }
    },
    "/data/dartboard-db.json": {
      get: {
        operationId: "getDartboardDatabase",
        summary: "Get the complete public Dartboard database",
        responses: { "200": { description: "Institution and correspondence metadata", content: { "application/json": { schema: { type: "object", required: ["schema", "source", "bodies", "ramps"], properties: { schema: { type: "string" }, source: { type: "object" }, bodies: { type: "array", items: { type: "object" } }, ramps: { type: "array", items: { type: "object" } } } } } } } }
      }
    },
    "/llms.txt": {
      get: {
        operationId: "getDartboardAgentGuide",
        summary: "Get the agent guide",
        responses: { "200": { description: "Plain-text agent guide", content: { "text/plain": { schema: { type: "string" } } } } }
      }
    },
    "/mcp.json": {
      get: {
        operationId: "getDartboardWebMCPManifest",
        summary: "Get WebMCP tool and resource manifest",
        responses: { "200": { description: "Read-only WebMCP manifest", content: { "application/json": { schema: { type: "object" } } } } }
      }
    },
    "/agent-sitemap.json": { get: { operationId: "getDartboardAgentSitemap", summary: "Get the agent resource directory", responses: { "200": { description: "JSON resource directory", content: { "application/json": { schema: { type: "object" } } } } } } },
    "/sitemap.xml": {
      get: {
        operationId: "getDartboardSitemap",
        summary: "Get the Dartboard resource sitemap",
        responses: {
          "200": {
            description: "XML sitemap",
            content: { "application/xml": { schema: { type: "string" } } }
          }
        }
      }
    }
  }
};
const webmcp = {
  schema: "cedwyn-webmcp-resource/1.1",
  name: "Disclosure Dartboard",
  version,
  host: "https://bucklerfamily.estate/",
  page: "https://bucklerfamily.estate/dartboard/",
  readOnly: true,
  transport: "Browser WebMCP via document.modelContext, registered by the estate's first-party agent-tools.js; static HTTP JSON resources are the fallback. This is not a standalone remote MCP-over-HTTP endpoint.",
  bridge: "https://bucklerfamily.estate/_cedwyn/agent-tools.js",
  resources: {
    agentIndex: "https://bucklerfamily.estate/dartboard/agent-index.json",
    database: "https://bucklerfamily.estate/dartboard/data/dartboard-db.json",
    apiSpec: "https://bucklerfamily.estate/dartboard/api-spec.json",
    openapi: "https://bucklerfamily.estate/dartboard/openapi.json",
    agentSitemap: "https://bucklerfamily.estate/dartboard/agent-sitemap.json",
    llms: "https://bucklerfamily.estate/dartboard/llms.txt"
  },
  tools: [
    { name: "search_dartboard_correspondence", readOnly: true, inputSchema: { type: "object", properties: { q: { type: "string" }, institution: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 50 } }, required: ["q"], additionalProperties: false }, description: "Search public correspondence metadata by subject, institution, reference or date." },
    { name: "get_dartboard_institution", readOnly: true, inputSchema: { type: "object", properties: { name: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 200 } }, required: ["name"], additionalProperties: false }, description: "Read an institution's public correspondence timeline, counts, escalation ramps and metadata." },
    { name: "list_case_public_resources", readOnly: true, inputSchema: { type: "object", properties: { section: { type: "string" } }, additionalProperties: false }, description: "List the machine-readable resources available for the current section or whole estate site, including Dartboard data and API documents." },
    { name: "read_case_public_resource", readOnly: true, inputSchema: { type: "object", properties: { path: { type: "string" } }, required: ["path"], additionalProperties: false }, description: "Fetch a public same-origin JSON or text resource." }
  ],
  privacy: "Metadata only: no email bodies, private addresses, attachment contents or mailbox credentials."
};
await writeFile(join(OUT, "agent-index.json"), JSON.stringify(agentIndex, null, 2) + "\n");
await writeFile(join(OUT, "openapi.json"), JSON.stringify(openapi, null, 2) + "\n");
await writeFile(join(OUT, "api-spec.json"), JSON.stringify(openapi, null, 2) + "\n");
await writeFile(join(OUT, "mcp.json"), JSON.stringify(webmcp, null, 2) + "\n");
await writeFile(join(OUT, "llms.txt"), [
  "# Disclosure Dartboard", "",
  "Public, read-only metadata about correspondence concerning Great House Farm (Tŷ Mawr), Llandough.", "",
  "## Machine-readable resources",
  "- Agent index: https://bucklerfamily.estate/dartboard/agent-index.json",
  "- Full database: https://bucklerfamily.estate/dartboard/data/dartboard-db.json",
  "- OpenAPI specification: https://bucklerfamily.estate/dartboard/api-spec.json",
  "- OpenAPI compatibility path: https://bucklerfamily.estate/dartboard/openapi.json",
  "- Agent resource directory: https://bucklerfamily.estate/dartboard/agent-sitemap.json",
  "- WebMCP manifest: https://bucklerfamily.estate/dartboard/mcp.json",
  "- XML sitemap: https://bucklerfamily.estate/dartboard/sitemap.xml", "",
  "## Agent access",
  "The estate's first-party WebMCP bridge registers search_dartboard_correspondence, get_dartboard_institution, list_case_public_resources and read_case_public_resource in browsers exposing document.modelContext. Bridge: https://bucklerfamily.estate/_cedwyn/agent-tools.js. For ordinary HTTP agents, fetch the read-only JSON database and api-spec.json; no remote MCP-over-HTTP transport is claimed.", "",
  "## Interpretation",
  "This is a dated metadata snapshot, not a live inbox or task register. An acknowledgement is not a substantive answer; a withdrawal is the requester's closure of a line. Verify full source threads and legal regimes before acting. The board makes no findings about motive, wrongdoing, title or legal effect.", "",
  "## Privacy",
  "Metadata only: no email bodies, private addresses, attachment contents or mailbox credentials."
].join("\n") + "\n");
await writeFile(join(OUT, "robots.txt"), "User-agent: *\nAllow: /\nSitemap: https://bucklerfamily.estate/dartboard/sitemap.xml\n");
const sitemapUrls = ["https://bucklerfamily.estate/dartboard/", "https://bucklerfamily.estate/dartboard/agent-index.json", "https://bucklerfamily.estate/dartboard/data/dartboard-db.json", "https://bucklerfamily.estate/dartboard/openapi.json", "https://bucklerfamily.estate/dartboard/llms.txt", "https://bucklerfamily.estate/dartboard/mcp.json"];
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + sitemapUrls.map((url) => '  <url><loc>' + url + '</loc></url>').join("\n") + "\n</urlset>\n";
await writeFile(join(OUT, "sitemap.xml"), sitemap);
const agentSitemap = {
  schema: "cedwyn-agent-sitemap/1.0",
  title: "Disclosure Dartboard machine-readable resource index",
  generatedAt: db.built,
  baseUrl: "https://bucklerfamily.estate/dartboard/",
  readOnly: true,
  resources: [
    { path: "agent-index.json", type: "application/json", description: "Institution index, freshness and counts" },
    { path: "data/dartboard-db.json", type: "application/json", description: "Complete public correspondence metadata" },
    { path: "api-spec.json", type: "application/json", description: "OpenAPI 3.1 read-only API specification" },
    { path: "mcp.json", type: "application/json", description: "WebMCP tool and resource manifest" },
    { path: "llms.txt", type: "text/plain", description: "Agent instructions and interpretation cautions" },
    { path: "index.html", type: "text/html", description: "Human-readable interactive Dartboard" }
  ],
  privacy: "Metadata only; no email bodies, private addresses, attachment contents or mailbox credentials."
};
await writeFile(join(OUT, "agent-sitemap.json"), JSON.stringify(agentSitemap, null, 2) + "\n");
const size = (await stat(join(OUT, "data/dartboard-db.json"))).size;
console.log("[dartboard] " + cat.from + ": " + rows.length + " catalogue rows (" + appended + " from appends) → " + db.bodies.length + " bodies, " + events + " institution events (" + sentEmails + " unique sent / " + receivedEmails + " unique received), latest email " + db.source.latestEmail + ", " + (size / 1024).toFixed(0) + " KB → site/");
