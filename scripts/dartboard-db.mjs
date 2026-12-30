/**
 * Dartboard DB — built only from the central catalogue's email records (bucklerfamily-estate data/core/records/emails).
 *
 * Pure functions: no file or network access here (scripts/build-site.mjs does the I/O), so every rule is unit-tested in
 * scripts/dartboard-db.test.mjs. The output is the app's own database (site/data/dartboard-db.json). Statuses that depend
 * on "today" (waiting / overdue) are worked out in the browser from the dates stored here, so the board never freezes a
 * clock at build time.
 *
 * Evidential controls (issue #31): an acknowledgement or automatic reply is not a substantive answer; a withdrawal is the
 * requester closing the line, not an institutional outcome; separate threads and references stay separate; a colour is a
 * triage aid about how a line stands, never a finding about anyone's motive.
 */

/** Rights and remedies, ordered from first request (outer ring / first ramp) to enforcement (inner ring / final ramp).
 * Preservation can be requested urgently and in parallel; the displayed order is a navigation aid, not a rule to delay it.
 * Physical inspection is a practical verification avenue, not an automatic right of entry or inspection.
 */
export const RAMPS = [
  { key: "request", label: "FOI / EIR / SAR / records request", short: "Request",
    basis: { public: "FOIA 2000 s.1 · EIR 2004 reg.5 · UK GDPR Art.15 (where personal data is sought)", private: "Records enquiry by agreement · UK GDPR Art.15 (personal data only)", oversight: "Case, review or complaint submitted under the body's procedure" } },
  { key: "inspect", label: "Physical record check", short: "Record check",
    basis: { public: "Identify the actual record-holder and custodian; request a physical/manual check and inspection where lawfully available; match the record to its catalogue, index, label and file reference. This is a verification request, not a universal statutory inspection right.", private: "Ask the archive or custodian to verify the physical item and catalogue/label, and arrange access where its rules permit. A subject-access right covers personal data, not every historic record.", oversight: "Ask the body to verify and, where its procedure permits, inspect the relevant case file and its index." } },
  { key: "preserve", label: "Record preservation", short: "Preserve",
    basis: { public: "Ask the authority to retain relevant records, metadata, indexes and audit trails while enquiries/reviews continue; preservation can be requested urgently and in parallel.", private: "Ask the holder/custodian to retain relevant records, metadata, indexes and audit trails while enquiries continue.", oversight: "Ask the oversight body to retain the case file, decision record and audit trail." } },
  { key: "review", label: "Internal review / reconsideration", short: "Review",
    basis: { public: "FOIA s.45 Code of Practice (internal review) · EIR reg.11 reconsideration · request reconsideration of a SAR decision where appropriate", private: null, oversight: "Request reconsideration or review under the body's own case procedure; not every body offers an internal review." } },
  { key: "complaint", label: "Formal complaint", short: "Complaint",
    basis: { public: "The body's published complaints procedure, distinct from an FOI/EIR internal review.", private: "The body's own complaints procedure or governing body's complaints route.", oversight: "Service complaint about the body's handling, subject to its complaints procedure." } },
  { key: "regulator", label: "Independent regulator (e.g. ICO)", short: "Regulator",
    basis: { public: "ICO: FOIA s.50 application · EIR reg.18 complaint · UK GDPR Art.77 complaint, as applicable", private: "Sector regulator where the body's activity is regulated · ICO for subject-access/data-protection handling (UK GDPR Art.77)", oversight: null } },
  { key: "ombudsman", label: "Ombudsman / elected oversight", short: "Ombudsman",
    basis: { public: "PSOW or PHSO (via an MP), only where the body's jurisdiction permits · elected representatives / scrutiny", private: null, oversight: "A further independent oversight route only where jurisdiction permits; an ombudsman cannot generally review another ombudsman's decision." } },
  { key: "court", label: "Court action to enforce duties", short: "Court",
    basis: { public: "Information-rights tribunal where a statutory appeal exists · judicial review / other properly founded proceedings to challenge the institution's decision or failure to perform a legal duty. Not an application to set aside BP v Buckler [1987].", private: "A properly founded civil claim or pre-action disclosure route (e.g. CPR 31.16 where its conditions are met), directed at the institution's own conduct/duties; not an application to set aside BP v Buckler [1987].", oversight: "Judicial review or other properly founded proceedings concerning the body's own decision or failure to perform a legal duty; not an application to set aside BP v Buckler [1987]." } },
];

/** Body-specific wording for the regulator ramp. *//** Body-specific wording for the regulator ramp. */
const REGULATOR_OVERRIDE = {
  "HM Land Registry": "HM Land Registry Independent Complaints Reviewer · ICO (FOIA s.50)",
  "Heneb (formerly GGAT) / Historic Environment Record": "ICO (EIR reg.18 where the HER is environmental information) · Charity Commission",
  "Hugh James (successor to John Loosemore & Co.)": "Solicitors Regulation Authority · Legal Ombudsman",
  "Capital Law": "Solicitors Regulation Authority · Legal Ombudsman",
  "Blake Morgan LLP": "Solicitors Regulation Authority · Legal Ombudsman",
  "Linklaters": "Solicitors Regulation Authority · Legal Ombudsman",
  "Darwin Gray": "Solicitors Regulation Authority · Legal Ombudsman",
};

const RX = {
  court: /tribunal|judicial review|\bCPR\b|pre-action|claim form|court application|procedural enquiry/i,
  preserve: /preserv|do not destroy|retention hold/i,
  inspect: /physical (?:record|file|archive) (?:check|inspection)|(?:inspect|inspection) (?:the )?(?:physical )?(?:record|file|archive)|check (?:the )?(?:physical )?(?:record|file|archive)|custodian check|record-to-catalogue|catalogue-to-record|file retrieval/i,
  regulator: /\bICO\b|information commissioner|\bIC-\d|s\.?\s?50\b|independent complaints reviewer|\bICR\//i,
  review: /internal review|\bI\/R\b|\bIR\s?\d|IR20\d\d|review request|request for (an? )?review|reconsider/i,
  complaint: /complain/i,
  withdraw: /withdraw|year-end closure|no further response|no call needed|FYI only|as FYI/i,
  resume: /\bresume\b|please continue/i,
  chase: /^\s*(re|fw|fwd|re\[\d+\])\s*:|follow-?up|chase|clarif|further|outstanding|remaining|reminder|narrow|correction|supplement|update/i,
  auto: /^\s*(automatic reply|auto(mated)? response|out of office|gwyliau)|^automatic|libanswers|derbyniwyd|we have received|have received your|has been received|was received|acknowledg|please update the status|delayed response|verify your email|has been stored/i,
};

const STAGE_ORDER = ["preserve", "court", "regulator", "review", "complaint", "inspect"];
const FRESH = /\bfresh\b|\bnew (FOI|EIR|request)|new FOI\/EIR request/i;

/** The ramp an email belongs to, judged from its subject line. */
export function keywordStage(subject) {
  for (const k of STAGE_ORDER) if (RX[k].test(subject)) return k;
  return null;
}

export function isAuto(subject) {
  return RX.auto.test(subject);
}

/** Official reference numbers quoted in a subject line (FOI, EIR, ATISN, case, SAR and review refs). */
export function refsIn(subject) {
  const out = new Set();
  const pats = [
    /\bFOI\s?\d{4,6}\b/gi, /\bFOI[-\s/]?\d{2,4}[-/]\d{2,6}\b/gi, /\bFOI[-\s]?\d{2}-\d{2,3}\b/gi, /\bFOI\/\d{4}\/\d{2,5}\b/gi,
    /\bATISN\s?\d{2}-\d{3,4}\b/gi, /\bATISN\s?\d{5}\b/gi, /\bCAS-\d{5,6}(-[A-Z0-9]{6})?\b/g, /\bF2\d{5}\b/g, /\bD2\d{5}\b/g, /\bN610CGV\b/g,
    /\bIR\d{4}\/\d{4,6}\b/g, /\bIC-\d{5,6}-[A-Z0-9]{4}\b/g, /\bEIR\/\d{3,5}\/\d{4}\b/g, /\bEIR \d{4}\/\d{5,7}\b/g, /\bCWTO\d{6}\b/g,
    /\bTO\/HF\/\d{5}\/\d{2}\b/g, /\bICR\/\d{3}\/\d{2}\b/g, /\bVOG\d{9}\b/g, /\b00\d{6}\b/g, /\bBVFOI\/\d{2,3}\/\d{2}\b/g, /\bRC26-\d{4}\b/g,
    /\b26FOI \d{3}\b/g, /\bFOI2026\/\d{5,6}\b/g, /\b2026\/\d{4}\b/g, /\bIR1\d{3}\b/g, /\bFOIR26#\d{4,5}\/\d\b/g,
  ];
  for (const p of pats) for (const m of subject.matchAll(p)) out.add(m[0].replace(/\s+/g, " ").trim());
  return [...out];
}

/** UK (England and Wales) bank holidays, for the statutory 20-working-day clock. */
const BANK_HOLIDAYS = new Set([
  "2025-01-01", "2025-04-18", "2025-04-21", "2025-05-05", "2025-05-26", "2025-08-25", "2025-12-25", "2025-12-26",
  "2026-01-01", "2026-04-03", "2026-04-06", "2026-05-04", "2026-05-25", "2026-08-31", "2026-12-25", "2026-12-28",
  "2027-01-01", "2027-03-26", "2027-03-29", "2027-05-03", "2027-05-31", "2027-08-30", "2027-12-27", "2027-12-28",
]);

/** The date N working days after `iso` (day of receipt not counted). Returns YYYY-MM-DD. */
export function addWorkingDays(iso, n) {
  const d = new Date(iso.slice(0, 10) + "T12:00:00Z");
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    const s = d.toISOString().slice(0, 10);
    if (day !== 0 && day !== 6 && !BANK_HOLIDAYS.has(s)) left--;
  }
  return d.toISOString().slice(0, 10);
}

/** One calendar month later (UK GDPR Art.12(3)); clamps to the month's last day. */
export function addOneMonth(iso) {
  const [y, m, dd] = iso.slice(0, 10).split("-").map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const d = new Date(Date.UTC(y, m, Math.min(dd, last)));
  return d.toISOString().slice(0, 10);
}

const STATUTORY = /\bFOI|freedom of information|\bEIR\b|environmental information|ATISN|request for information|information request|subject access|\bSAR\b|internal review/i;

/** Which clock (if any) runs from a sent message: FOI/EIR 20 working days, SAR one month, otherwise none. */
export function clockFor(subject, bodyType, stage) {
  if (bodyType !== "public") return null;
  if (!["request", "review"].includes(stage)) return null;
  if (!STATUTORY.test(subject)) return null;
  return /subject access|\bSAR\b|D260928/i.test(subject) ? "sar" : "foi";
}

/** Resolve an index row's institutions to register names (aliases applied; unknown names reported). */
export function resolveNames(names, cfg) {
  return [...new Set(names.map((n) => cfg.aliases[n] || n))];
}

/**
 * Build the DB.
 * @param rows  catalogue email-index rows: [id, datetime, s|r, [institutions], from, subject, thread, tpublic, part, att, msgid, ev, red, headersOnly]
 * @param cfg   config/institutions.json
 * @param meta  { catalogueCommit, catalogueUpdated, builtAt, source }
 */
export function buildDb(rows, cfg, meta = {}) {
  const register = new Map(cfg.bodies.map((b) => [b.name, b]));
  const subjectRules = (cfg.subject_rules || []).map((r) => ({ rx: new RegExp(r.match, "i"), name: r.name }));
  const unknown = new Set();
  let unknownEvents = 0, supportEvents = 0;

  // 1. normalise rows; recover missing institutions from the same thread, then from subject rules
  const byThread = new Map();
  const msgs = [];
  const seen = new Set();
  for (const r of rows) {
    const [id, dt, dir, insts, , subject, thread, , , , msgid] = r;
    if (!dt || dt < "2025-01-01") continue; // the board runs 2025 → 2027
    const key = msgid || id;
    if (seen.has(key)) continue;
    seen.add(key);
    const m = { id, dt, dir: dir === "s" ? "sent" : "received", subject: String(subject || ""), thread: thread || id,
      insts: resolveNames(insts || [], cfg), headersOnly: !!r[13] };
    msgs.push(m);
    if (m.insts.length) byThread.set(m.thread, m.insts);
  }
  for (const m of msgs) {
    if (!m.insts.length && byThread.has(m.thread)) m.insts = byThread.get(m.thread);
    if (!m.insts.length) {
      const hit = subjectRules.find((s) => s.rx.test(m.subject));
      if (hit) m.insts = [hit.name];
    }
  }
  msgs.sort((a, b) => (a.dt < b.dt ? -1 : a.dt > b.dt ? 1 : a.id.localeCompare(b.id)));

  // 2. per institution, per thread: stage of every message
  const inst = new Map();
  const unassigned = [];
  const ensure = (name) => {
    if (!inst.has(name)) inst.set(name, { name, events: [], threads: new Map() });
    return inst.get(name);
  };
  for (const m of msgs) {
    if (!m.insts.length) { unassigned.push(m.id); continue; }
    for (const name of m.insts) {
      const reg = register.get(name);
      if (!reg) { unknown.add(name); unknownEvents++; continue; }
      if (reg.type === "support" || reg.type === "channel") { supportEvents++; continue; }
      const I = ensure(name);
      const kw = keywordStage(m.subject);
      const refs = refsIn(m.subject);
      // a message that opens a new thread but quotes the reference of an earlier line joins that line
      let thread = m.thread;
      if (!I.threads.has(thread) && refs.length) {
        const earlier = [...I.events].reverse().find((e) => e.refs.some((r) => refs.includes(r)));
        if (earlier) thread = earlier.thread;
      }
      const th = I.threads.get(thread) || { stage: null, sent: 0, firstDt: m.dt };
      const withdraw = RX.withdraw.test(m.subject);
      const resume = m.dir === "sent" && RX.resume.test(m.subject);
      const auto = m.dir === "received" && isAuto(m.subject);
      const chase = m.dir === "sent" && RX.chase.test(m.subject);
      let stage;
      if (m.dir === "sent") {
        if ((withdraw || resume) && th.stage) stage = th.stage; // closing or reopening a line stays on that line's avenue
        else if (kw) stage = kw;
        else if (FRESH.test(m.subject)) stage = "request";
        else if (th.sent === 0 && th.stage === null && !chase) stage = "request";
        else stage = th.stage || "request"; // a chase is an action on the existing avenue, not a separate ramp
        th.sent++;
      } else {
        stage = (kw && kw !== "preserve") ? kw : (th.stage || kw || "request");
      }
      // a body's own board never shows a regulator rung for oversight bodies: their case lines sit on request/chase
      if (reg.type === "oversight" && stage === "regulator") stage = m.dir === "sent" && th.sent > 1 ? "chase" : "request";
      if (reg.type === "private" && stage === "review") stage = "complaint";
      if (m.dir === "sent") th.stage = stage === "chase" ? th.stage || "request" : stage;
      else if (th.stage === null) th.stage = stage;
      I.threads.set(thread, th);
      // a statutory clock starts from a request or review request, a fresh/narrowed request, or a request to resume one
      const starts = m.dir === "sent" && !withdraw && (!chase || resume);
      const clock = starts ? clockFor(m.subject, reg.type, stage) : null;
      I.events.push({
        id: m.id, d: m.dt.slice(0, 10), t: m.dt, dir: m.dir === "sent" ? "s" : "r", ramp: stage, thread,
        s: m.subject, auto: auto || undefined, wd: withdraw || undefined, rs: resume || undefined, ho: m.headersOnly || undefined,
        due: clock === "foi" ? addWorkingDays(m.dt, 20) : clock === "sar" ? addOneMonth(m.dt) : undefined,
        refs,
      });
    }
  }

  // 3. oversight routes reflected on the target body's board (e.g. a PSOW complaint about the Welsh Government)
  const OVERSIGHT_RAMP = { "Information Commissioner's Office": "regulator", "HM Land Registry (Independent Complaints Reviewer)": "regulator" };
  for (const I of [...inst.values()]) {
    const reg = register.get(I.name);
    if (reg.type !== "oversight") continue;
    const ramp = OVERSIGHT_RAMP[I.name] || "ombudsman";
    for (const e of I.events) {
      for (const r of subjectRules) {
        if (r.name === I.name || !r.rx.test(e.s)) continue;
        const treg = register.get(r.name);
        if (!treg || treg.type === "support" || treg.type === "channel") continue;
        const T = ensure(r.name);
        if (T.events.some((x) => x.id === e.id)) continue;
        T.events.push({ ...e, ramp, via: I.name, due: undefined });
      }
    }
  }
  if (inst.has("HM Land Registry (Independent Complaints Reviewer)") && inst.has("HM Land Registry")) {
    const T = inst.get("HM Land Registry");
    for (const e of inst.get("HM Land Registry (Independent Complaints Reviewer)").events)
      if (!T.events.some((x) => x.id === e.id)) T.events.push({ ...e, ramp: "regulator", via: "HM Land Registry (Independent Complaints Reviewer)", due: undefined });
  }

  // 4. assemble bodies with ramp applicability
  const bodies = [];
  for (const I of inst.values()) {
    const reg = register.get(I.name);
    I.events.sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
    const ramps = RAMPS.map((R) => {
      let basis = R.basis[reg.type];
      if (R.key === "regulator" && REGULATOR_OVERRIDE[I.name]) basis = REGULATOR_OVERRIDE[I.name];
      if (R.key === "regulator" && reg.type === "public" && reg.regime === "EIR only") basis = "ICO: EIR reg.18 (applying FOIA s.50)";
      return { key: R.key, applicable: basis != null, basis: basis || "Not available for this kind of body" };
    });
    const sent = I.events.filter((e) => e.dir === "s" && !e.via).length;
    const recv = I.events.filter((e) => e.dir === "r" && !e.via).length;
    bodies.push({ name: I.name, short: reg.short || I.name, type: reg.type, group: reg.group || "", regime: reg.regime || null,
      first: I.events[0]?.d || null, last: I.events[I.events.length - 1]?.d || null, sent, recv, ramps, events: I.events });
  }
  // wheel order: by group, then by volume of correspondence
  const presentGroups = new Set(bodies.map((b) => b.group).filter(Boolean));
  const groups = [...new Set(cfg.bodies.map((b) => b.group).filter((g) => g && presentGroups.has(g)))];
  bodies.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || (b.sent + b.recv) - (a.sent + a.recv) || a.name.localeCompare(b.name));
  bodies.forEach((b, i) => (b.n = i + 1));

  const institutionSent = bodies.reduce((n, b) => n + b.sent, 0);
  const institutionReceived = bodies.reduce((n, b) => n + b.recv, 0);
  const uniqueSent = msgs.filter((m) => m.dir === "sent").length;
  const uniqueReceived = msgs.filter((m) => m.dir === "received").length;
  return {
    schema: "dartboard-db/1.0.0",
    reconciliation: { catalogueRows: rows.length, uniqueMessages: msgs.length, duplicateRows: rows.length - msgs.length,
      uniqueSent, uniqueReceived, institutionSent, institutionReceived,
      multiInstitutionSentExtra: Math.max(0, institutionSent - uniqueSent),
      multiInstitutionReceivedExtra: Math.max(0, institutionReceived - uniqueReceived),
      unassigned: unassigned.length, unknownNames: unknown.size, unknownEvents, supportEvents,
      institutions: bodies.length, groups: groups.length },
    built: meta.builtAt || null,
    source: { catalogue: "unclehowell/bucklerfamily-estate data/core/records/emails", commit: meta.catalogueCommit || null,
      updated: meta.catalogueUpdated || null, rows: rows.length, from: meta.source || null,
      latestEmail: msgs.length ? msgs[msgs.length - 1].dt : null },
    window: { from: "2025-01-01", to: "2027-12-31" },
    ramps: RAMPS.map(({ key, label, short }) => ({ key, label, short })),
    groups,
    bodies,
    excluded: { unassigned: unassigned.length, unknownNames: [...unknown].sort(), unknownEvents, supportEvents },
  };
}

/**
 * Status of one ramp of one body on a given day — shared by the browser and the tests.
 * replied: a non-automatic reply came after our last message (not a question-level answer finding) · waiting: our message is the latest, inside its clock or with no
 * statutory clock · overdue: a statutory clock (FOI/EIR 20 working days, SAR one month) has run out with no reply after it ·
 * withdrawn: our latest message on this ramp withdrew the line and nothing resumed it · open: available but not yet used ·
 * na: not available for this kind of body.
 */
export function rampStatus(body, rampKey, today) {
  const R = body.ramps.find((r) => r.key === rampKey);
  if (!R || !R.applicable) return "na";
  const ev = body.events.filter((e) => e.ramp === rampKey);
  if (!ev.length) return "open";
  const byThread = new Map();
  for (const e of ev) {
    if (!byThread.has(e.thread)) byThread.set(e.thread, []);
    byThread.get(e.thread).push(e);
  }
  const states = [];
  for (const list of byThread.values()) {
    const lastSent = [...list].reverse().find((e) => e.dir === "s");
    const lastReply = [...list].reverse().find((e) => e.dir === "r" && !e.auto);
    if (lastSent && lastSent.wd && !(lastReply && lastReply.t > lastSent.t && !lastReply.wd)) { states.push("withdrawn"); continue; }
    if (!lastSent) { states.push(lastReply ? (lastReply.wd ? "withdrawn" : "replied") : "waiting"); continue; }
    if (lastReply && lastReply.t > lastSent.t) { states.push(lastReply.wd ? "withdrawn" : "replied"); continue; }
    // our message is the latest: overdue only if a statutory clock is running and no non-automatic reply came after it
    const clock = [...list].reverse().find((e) => e.dir === "s" && e.due);
    const replyAfterClock = clock && list.some((e) => e.dir === "r" && !e.auto && e.t > clock.t);
    states.push(clock && !replyAfterClock && today > clock.due ? "overdue" : "waiting");
  }
  for (const s of ["overdue", "waiting", "replied", "withdrawn"]) if (states.includes(s)) return s;
  return "open";
}
