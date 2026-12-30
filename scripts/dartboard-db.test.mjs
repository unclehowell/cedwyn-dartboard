import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildDb, rampStatus, keywordStage, isAuto, addWorkingDays, addOneMonth, clockFor, refsIn, RAMPS } from "./dartboard-db.mjs";

const cfg = JSON.parse(readFileSync(new URL("../config/institutions.json", import.meta.url)));
const row = (id, dt, dir, inst, subject, thread, msg) => [id, dt, dir, inst ? [inst] : [], "", subject, thread, 0, 26, 0, msg || "gm-" + id, "", 0, 0];

test("eight rights/remedy rings run from initial request on the outside to court enforcement inside", () => {
  assert.deepEqual(RAMPS.map((r) => r.key), ["request", "inspect", "preserve", "review", "complaint", "regulator", "ombudsman", "court"]);
  assert.match(RAMPS[0].label, /FOI/);
  assert.match(RAMPS[1].label, /Physical record check/);
  assert.match(RAMPS[7].basis.public, /Not an application to set aside BP v Buckler/);
});

test("subject keywords place an email on its ramp", () => {
  assert.equal(keywordStage("Preservation notice — do not destroy records"), "preserve");
  assert.equal(keywordStage("Internal Review Request — FOI 14786"), "review");
  assert.equal(keywordStage("Withdrawal of complaint — FOI2026/11260 / IR2026/06711"), "review"); // IR ref outranks the word complaint
  assert.equal(keywordStage("Complaint — Welsh Government handling of TO/HF/05677/26"), "complaint");
  assert.equal(keywordStage("Your email to the ICO - Case Reference IC-546505-W6P0"), "regulator");
  assert.equal(keywordStage("Physical record check — archive box and catalogue label"), "inspect");
  assert.equal(keywordStage("Follow-up: physical file inspection"), "inspect");
  assert.equal(keywordStage("BP Properties Ltd v Buckler [1987] EWCA Civ 2 — procedural enquiry"), "court");
  assert.equal(keywordStage("Records request — Lambeth Palace Library"), null);
});

test("automatic replies and acknowledgements are not answers", () => {
  for (const s of ["Automatic reply: Enquiry", "Auto Response", "Your submission to LibAnswers was received.", "Derbyniwyd eich cwestiwn gan LibAnswers.",
    "We have received your email. Rydym wedi derbyn eich ebost", "Acknowledgement: our reference - 261029052 FOI"]) assert.ok(isAuto(s), s);
  assert.ok(!isAuto("RESPONSE Freedom of Information Request 1188/26"));
});

test("statutory clocks: 20 working days (bank holidays skipped) and one month", () => {
  assert.equal(addWorkingDays("2026-12-01T15:00:00Z", 20), "2026-12-31"); // 25 and 28 Dec are bank holidays
  assert.equal(addWorkingDays("2026-11-02", 20), "2026-11-30");
  assert.equal(addOneMonth("2026-01-31"), "2026-02-28");
  assert.equal(clockFor("FOI request — railway plans", "public", "request"), "foi");
  assert.equal(clockFor("Subject Access Request: D260928", "public", "request"), "sar");
  assert.equal(clockFor("FOI request", "private", "request"), null); // no FOIA clock for private bodies
  assert.equal(clockFor("Re: FOI request", "public", "chase"), null); // a chase does not restart the clock
});

test("official references are kept separate", () => {
  assert.deepEqual(refsIn("Year-end withdrawal — FOI26520, FOI26521, FOI26600").sort(), ["FOI26520", "FOI26521", "FOI26600"]);
  assert.ok(refsIn("Environmental Information Regulations 2004 - F261029 and FOI request - F261030").includes("F261030"));
});

test("a chase stays on the original request avenue and does not restart its statutory clock", () => {
  const db = buildDb([
    row("EV-1", "2026-09-01T10:00:00Z", "s", "Vale of Glamorgan Council", "FOI request — deed wallet", "t1"),
    row("EV-2", "2026-09-03T10:00:00Z", "s", "Vale of Glamorgan Council", "Re: FOI request — clarification", "t1"),
  ], cfg);
  const b = db.bodies.find((x) => x.name === "Vale of Glamorgan Council");
  assert.deepEqual(b.events.map((e) => e.ramp), ["request", "request"]);
  assert.ok(b.events[0].due);
  assert.equal(b.events[1].due, undefined);
  assert.equal(rampStatus(b, "request", "2026-10-10"), "overdue");
  assert.equal(b.events.some((e) => e.ramp === "chase"), false);
});

test("a thread's status: overdue, unassessed reply received, withdrawn, resumed", () => {
  const rows = [
    row("EV-1", "2026-09-01T10:00:00Z", "s", "Vale of Glamorgan Council", "FOI request — deed wallet", "t1"),
    row("EV-2", "2026-09-01T10:05:00Z", "r", "Vale of Glamorgan Council", "Automatic reply: FOI request", "t1"),
    row("EV-3", "2026-10-01T10:00:00Z", "s", "Glamorgan Archives", "Records enquiry — DBDT/123/7", "t2"),
    row("EV-4", "2026-10-03T10:00:00Z", "r", "Glamorgan Archives", "RE: Records enquiry — DBDT/123/7", "t2"),
    row("EV-5", "2026-10-10T10:00:00Z", "s", "Ministry of Defence", "FOI request — 1988 records", "t3"),
    row("EV-6", "2026-11-19T10:00:00Z", "s", "Ministry of Defence", "Withdrawal — FOI2026/23272", "t3"),
    row("EV-7", "2026-10-10T10:00:00Z", "s", "Ordnance Survey", "FOI request — mapping", "t4"),
    row("EV-8", "2026-11-19T10:00:00Z", "s", "Ordnance Survey", "Year-end withdrawal — FOI-26-54", "t4"),
    row("EV-9", "2026-12-01T10:00:00Z", "s", "Ordnance Survey", "FOI-26-54 — request to resume", "t4"),
  ];
  const db = buildDb(rows, cfg);
  const B = (n) => db.bodies.find((b) => b.name === n);
  assert.equal(rampStatus(B("Vale of Glamorgan Council"), "request", "2026-12-01"), "overdue"); // auto-reply does not stop the clock
  assert.equal(rampStatus(B("Vale of Glamorgan Council"), "request", "2026-09-10"), "waiting");
  assert.equal(rampStatus(B("Glamorgan Archives"), "request", "2026-12-01"), "replied");
  assert.equal(rampStatus(B("Ministry of Defence"), "request", "2026-12-01"), "withdrawn");
  assert.equal(rampStatus(B("Ordnance Survey"), "request", "2026-12-01"), "waiting"); // resumed: a fresh clock from 1 Dec
  assert.equal(rampStatus(B("Ordnance Survey"), "review", "2026-12-01"), "open");
});


test("later replies remain unassessed and the public page explains its evidence limits", () => {
  const app = readFileSync(new URL("../site-src/app.js", import.meta.url), "utf8");
  const page = readFileSync(new URL("../site-src/index.html", import.meta.url), "utf8");
  const dbRules = readFileSync(new URL("./dartboard-db.mjs", import.meta.url), "utf8");
  assert.match(app, /Reply received · not assessed/);
  assert.match(app, /No email recorded · verify/);
  assert.match(app, /does not establish that it was unused or exhausted/);
  assert.doesNotMatch(app, /Available for this body and not used yet/);
  assert.match(app, /sel = -1/);
  assert.match(app, /No global counters or unsolicited institution selection/);
  assert.match(app, /if \(fromDartboard\) renderSelectedCell/);
  assert.match(app, /STALE SNAPSHOT/);
  assert.match(page, /physical record check → preservation → internal review/);
  assert.match(app, /cannot establish whether each question was answered or disclosure was complete/);
  assert.doesNotMatch(app, /label: "Answered"/);
  assert.match(page, /correspondence-level snapshot only/i);
  assert.match(page, /one consolidated digest per calendar month/i);
  assert.match(dbRules, /replied: a non-automatic reply/);
});

test("every cell has a state: private bodies have no internal-review rung, oversight bodies no regulator rung", () => {
  const db = buildDb([
    row("EV-1", "2026-05-01T10:00:00Z", "s", "BP", "Records enquiry", "a"),
    row("EV-2", "2026-05-01T10:00:00Z", "s", "Information Commissioner's Office", "Complaint about Llandough Community Council", "b"),
  ], cfg);
  const bp = db.bodies.find((b) => b.name === "BP"), ico = db.bodies.find((b) => b.name === "Information Commissioner's Office");
  assert.equal(rampStatus(bp, "review", "2026-12-01"), "na");
  assert.equal(rampStatus(ico, "regulator", "2026-12-01"), "na");
  for (const b of db.bodies) for (const r of RAMPS)
    assert.ok(["overdue", "waiting", "replied", "withdrawn", "open", "na"].includes(rampStatus(b, r.key, "2026-12-01")));
  // the ICO complaint also shows on the Council's regulator ramp
  const lcc = db.bodies.find((b) => b.name === "Llandough Community Council");
  assert.ok(lcc && lcc.events.some((e) => e.ramp === "regulator" && e.via === "Information Commissioner's Office"));
});

test("missing institutions are recovered from the thread; support bodies stay off the board; duplicates collapse", () => {
  const db = buildDb([
    row("EV-1", "2026-09-30T10:00:00Z", "s", "Welsh Government / Cadw", "Complaint — listing", "t"),
    row("EV-2", "2026-09-30T11:00:00Z", "r", null, "Correspondence Receipt TO/HF/05677/26", "t"),
    row("EV-3", "2026-09-30T11:00:00Z", "r", null, "Correspondence Receipt TO/HF/05677/26", "t", "gm-EV-2"),
    row("EV-4", "2026-11-19T10:00:00Z", "s", "Victim Support", "Victim Support", "v"),
    row("EV-5", "2016-11-20T10:00:00Z", "r", "Member of Parliament", "Automatic reply", "old"),
  ], cfg);
  assert.deepEqual(db.bodies.map((b) => b.name), ["Welsh Government / Cadw"]);
  assert.equal(db.bodies[0].events.length, 2);
  assert.deepEqual(db.excluded.unknownNames, []);
});

test("register covers every body named in the catalogue rows the build reads", () => {
  const names = new Set(cfg.bodies.map((b) => b.name));
  for (const a of Object.values(cfg.aliases)) assert.ok(names.has(a), a);
});


test("renderer covers every emitted state and safely falls back for unknown states", () => {
  const app = readFileSync(new URL("../site-src/app.js", import.meta.url), "utf8");
  for (const state of ["overdue", "waiting", "replied", "withdrawn", "open", "na", "unknown"]) {
    assert.ok(app.includes("  " + state + ": {"), state);
  }
  assert.ok(app.includes("const statusInfo = (key) => STATUS[key] || STATUS.unknown;"));
  assert.ok(!app.includes("STATUS[s]") && !app.includes("STATUS[k]"));
  assert.ok(app.includes("Reply received · not assessed"));
});
