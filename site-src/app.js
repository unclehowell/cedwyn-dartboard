// Disclosure Dartboard — static page over the app's own DB (data/dartboard-db.json), which is built from the central
// catalogue's email records. Status that depends on today's date is worked out here, in the visitor's browser.
import { rampStatus } from "./dartboard-db.js";

const NS = "http://www.w3.org/2000/svg";
const $ = (s) => document.querySelector(s);
const CAT = location.hostname.endsWith("bucklerfamily.estate") ? "" : "https://bucklerfamily.estate";
const catUrl = (id) => `${CAT}/catalogue/?id=${encodeURIComponent(id)}`;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmt = (d) => (d ? `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : "—");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const now = new Date();
const TODAY = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())).toISOString().slice(0, 10);

const STATUS = {
  overdue: { label: "Overdue", colour: "var(--overdue)", fill: "#e5484d", long: "A statutory time limit has passed with no reply recorded" },
  waiting: { label: "Awaiting reply", colour: "var(--waiting)", fill: "#f0a020", long: "Our latest message is waiting for a reply" },
  replied: { label: "Reply received · not assessed", colour: "var(--replied)", fill: "#8e82ba", long: "A non-automatic reply is recorded after our latest sent message; this metadata does not establish which questions it answered or whether the response was complete" },
  withdrawn: { label: "Withdrawn", colour: "var(--withdrawn)", fill: "#c9ccd2", long: "Closed by the requester (not the institution's outcome)" },
  open: { label: "Open option", colour: "var(--open)", fill: "#26365f", long: "Available for this body, not used yet" },
  na: { label: "Not available", colour: "var(--faint)", fill: "url(#hatch)", long: "This option does not apply to this kind of body" },
  unknown: { label: "Unmapped status · check record", colour: "var(--faint)", fill: "#49516a", long: "The renderer received an unrecognised status. Check the source record before relying on its status or colour." },
};
const statusInfo = (key) => STATUS[key] || STATUS.unknown;
const TYPE_LABEL = { public: "Public authority (FOIA / EIR)", private: "Private body (outside FOIA)", oversight: "Regulator, ombudsman or elected representative" };

let db, bodies, sel = 0, zoom = 1;

function el(tag, attrs = {}, parent) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  if (parent) parent.appendChild(n);
  return n;
}

/* ----------------------------------------------------------------------------------------------------------- data */
function statusesOf(b) {
  return db.ramps.map((r) => rampStatus(b, r.key, TODAY));
}

async function load() {
  const r = await fetch("data/dartboard-db.json", { cache: "no-cache" });
  if (!r.ok) throw new Error(`dartboard-db.json: ${r.status}`);
  db = await r.json();
  bodies = db.bodies;
  bodies.forEach((b) => { b.st = statusesOf(b); b.slug = slug(b.short || b.name); });
}

/* ---------------------------------------------------------------------------------------------------------- tally */
function renderTally() {
  const c = { overdue: 0, waiting: 0, replied: 0, open: 0, withdrawn: 0 };
  let sent = 0, recv = 0;
  for (const b of bodies) {
    for (const s of b.st) if (s in c) c[s]++;
    sent += b.sent; recv += b.recv;
  }
  const red = bodies.filter((b) => b.st.includes("overdue")).length;
  const wd = bodies.reduce((n, b) => n + b.events.filter((e) => e.dir === "s" && e.wd && !e.via).length, 0);
  const rs = bodies.reduce((n, b) => n + b.events.filter((e) => e.dir === "s" && e.rs && !e.via).length, 0);
  const rec = db.reconciliation || {};
  $("#tally").innerHTML = `
    <div class="tile"><b>${bodies.length}</b><span>registered institutions</span></div>
    <div class="tile overdue"><b>${c.overdue}</b><span>lines overdue · ${red} bodies</span></div>
    <div class="tile waiting"><b>${c.waiting}</b><span>lines awaiting a reply</span></div>
    <div class="tile open"><b>${c.open}</b><span>options not yet used</span></div>
    <p class="tally-note">${rec.uniqueSent ?? sent} unique emails sent · ${rec.uniqueReceived ?? recv} received since Jan 2025 (${sent} sent and ${recv} received institution attributions; a message to several bodies counts once per body) · ${c.replied} lines with a later reply · not assessed · ${wd} withdrawal emails sent, ${rs} lines asked to resume. Remainder: ${rec.unassigned ?? 0} unassigned, ${rec.unknownEvents ?? 0} events for ${rec.unknownNames ?? 0} unregistered names/domains not counted as institutions.</p>`;
  const latest = db.source.latestEmail?.slice(0, 10);
  const catalogueUpdated = db.source.updated?.slice(0, 10);
  $("#lede").textContent = `v1.2.1 · catalogue updated ${fmt(catalogueUpdated)}`;
  $("#fresh").textContent = `latest email ${fmt(latest)} · catalogue updated ${fmt(catalogueUpdated)} · status projected to ${fmt(TODAY)} from this dated snapshot, not a live inbox · snapshot built ${fmt(db.built?.slice(0, 10))} · tap a gauge for detail`;
  document.querySelectorAll("#tally .tile").forEach((t) => { t.setAttribute("role", "button"); t.setAttribute("tabindex", "0"); t.style.cursor = "pointer";
    const open = () => { $("#sheet-body").innerHTML = `<h2 id="sheet-title">Where things stand</h2><p>${sent} emails sent · ${recv} received since Jan 2025 · ${c.replied} lines with a later reply · not assessed · ${wd} withdrawal emails, ${rs} lines asked to resume.</p><p>Catalogue updated ${fmt(catalogueUpdated)}; latest email ${fmt(latest)}; snapshot built ${fmt(db.built?.slice(0,10))}; status projected to ${fmt(TODAY)}. Preservation holds and draft gate are dated separately and are not part of these totals.</p><p>A later reply is not proof that every question was answered. This metadata view cannot assess completeness; check the full thread. Silence and “not held” are not admissions or proof of destruction.</p>`; $("#sheet").hidden = false; };
    t.addEventListener("click", open); t.addEventListener("keydown", (e) => { if (e.key === "Enter") open(); }); });
  $("#build-line").textContent = `Database ${db.schema}, built ${db.built?.replace("T", " ").slice(0, 16)} UTC from ${db.source.rows} catalogue email rows (${db.source.from || "catalogue"}).`;
}

/* ---------------------------------------------------------------------------------------------------------- wheel */
const R_BULL = 44, R_OUT = 172, R_NUM = 180, R_GRP = 190;
function arc(r0, r1, a0, a1) {
  const p = (r, a) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${p(r1, a0)}A${r1} ${r1} 0 ${large} 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 ${large} 0 ${p(r0, a0)}Z`;
}
function renderWheel() {
  const svg = $("#wheel");
  svg.querySelectorAll(":scope > :not(title)").forEach((n) => n.remove());
  const defs = el("defs", {}, svg);
  const pat = el("pattern", { id: "hatch", width: 4, height: 4, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  el("rect", { width: 4, height: 4, fill: "#24282f" }, pat);
  el("line", { x1: 0, y1: 0, x2: 0, y2: 4, stroke: "#3c424d", "stroke-width": 1.6 }, pat);

  const n = bodies.length, step = (2 * Math.PI) / n, start = -Math.PI / 2;
  const rings = db.ramps.length, rw = (R_OUT - R_BULL) / rings;
  el("circle", { r: R_GRP + 8, fill: "#101318" }, svg);

  // group bands
  let g0 = 0;
  for (let i = 1; i <= n; i++) {
    if (i < n && bodies[i].group === bodies[g0].group) continue;
    const a0 = start + g0 * step, a1 = start + i * step;
    const k = db.groups.indexOf(bodies[g0].group);
    el("path", { d: arc(R_NUM + 5, R_GRP + 6, a0, a1), fill: k % 2 ? "#2a2618" : "#1f2430" }, svg);
    if (true) { // every dropdown group is labelled on the board, however small its sector
      const id = `g${g0}`, mid = (a0 + a1) / 2, flip = Math.sin(mid) > 0.15;
      const rr = R_GRP + 0.5;
      const [s, e] = flip ? [a1, a0] : [a0, a1];
      el("path", { id, d: `M${rr * Math.cos(s)} ${rr * Math.sin(s)}A${rr} ${rr} 0 0 ${flip ? 0 : 1} ${rr * Math.cos(e)} ${rr * Math.sin(e)}`, fill: "none" }, defs);
      const t = el("text", { class: "grp", dy: flip ? 4 : 0 }, svg);
      const tp = el("textPath", { href: `#${id}`, startOffset: "50%", "text-anchor": "middle" }, t);
      tp.textContent = bodies[g0].group.toUpperCase();
    }
    g0 = i;
  }

  bodies.forEach((b, i) => {
    const a0 = start + i * step, a1 = a0 + step;
    const g = el("g", { class: "slice" + (i === sel ? " sel" : ""), tabindex: 0, role: "button", "aria-label": `${b.n}. ${b.name}: ${summary(b)}` }, svg);
    b.st.forEach((s, k) => {
      const r1 = R_OUT - k * rw, r0 = r1 - rw;
      const p = el("path", { class: "cell", d: arc(r0, r1, a0, a1), fill: statusInfo(s).fill }, g);
      p.addEventListener("click", (ev) => { ev.stopPropagation(); choose(i); openCell(b, k); });
    });
    const am = (a0 + a1) / 2;
    const t = el("text", { class: "num", x: (R_NUM * Math.cos(am)).toFixed(2), y: (R_NUM * Math.sin(am)).toFixed(2) }, g);
    t.textContent = b.n;
    g.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); choose(i, true); } });
  });

  // ring guides + bull
  for (let k = 0; k <= rings; k++) el("circle", { r: R_OUT - k * rw, fill: "none", stroke: "#0f1115", "stroke-width": 0.8 }, svg);
  el("circle", { r: R_BULL, fill: "#14171d", stroke: "#c9a24a", "stroke-width": 1.2 }, svg);
  const b = bodies[sel];
  const t1 = el("text", { class: "bull-t", y: -12 }, svg); t1.textContent = `${b.n}`;
  const t2 = el("text", { class: "bull-s", y: 1 }, svg); t2.textContent = (b.short || b.name).slice(0, 18);
  const st = b.st.filter((s) => s !== "na" && s !== "open").length;
  const t3 = el("text", { class: "bull-s", y: 12 }, svg); t3.textContent = `${st} of ${b.st.filter((s) => s !== "na").length} options used`;
  const t4 = el("text", { class: "bull-s", y: 22 }, svg); t4.textContent = b.st.includes("overdue") ? "overdue line" : b.st.includes("waiting") ? "awaiting reply" : "";
}
function summary(b) {
  const c = {};
  b.st.forEach((s) => (c[s] = (c[s] || 0) + 1));
  return Object.entries(c).map(([k, v]) => `${v} ${statusInfo(k).label.toLowerCase()}`).join(", ");
}

/* --------------------------------------------------------------------------------------------------------- ramps */
const W0 = 360, TOP = 70, RH = 66, BOTTOM = 26, PAD_L = 8, PAD_R = 8, TILT = 10, GH = 8;
const T0 = Date.UTC(2025, 0, 1), T1 = Date.UTC(2028, 0, 1);
function tOf(d) { return Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)); }

function renderRamps() {
  const b = bodies[sel];
  const svg = $("#ramps");
  svg.querySelectorAll(":scope > :not(title)").forEach((n) => n.remove());
  const W = W0 * zoom, N = db.ramps.length, H = TOP + N * RH + BOTTOM;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.style.width = zoom === 1 ? "100%" : `${zoom * 100}%`;
  const x0 = PAD_L, x1 = W - PAD_R;
  const X = (d) => x0 + ((tOf(d) - T0) / (T1 - T0)) * (x1 - x0);
  const yMid = (i) => H - BOTTOM - i * RH - GH; // ramp 0 is the bottom girder
  const Y = (i, x) => yMid(i) + TILT / 2 - (TILT * (x - x0)) / (x1 - x0); // right end (2027) higher
  const defs = el("defs", {}, svg);
  const pat = el("pattern", { id: "hatchR", width: 5, height: 5, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
  el("rect", { width: 5, height: 5, fill: "#22262d" }, pat);
  el("line", { x1: 0, y1: 0, x2: 0, y2: 5, stroke: "#3a3f48", "stroke-width": 2 }, pat);

  // year bands behind everything
  for (let y = 2025; y <= 2027; y++) {
    const a = X(`${y}-01-01`), z = X(`${y + 1}-01-01`);
    el("rect", { x: a, y: 0, width: z - a, height: H, fill: y % 2 ? "#0b0d12" : "#090a0e" }, svg);
  }

  const st = b.st;
  // ladders: between consecutive applicable ramps, at the date the upper option was first used (dashed at today if unused)
  const appl = db.ramps.map((_, i) => b.ramps[i].applicable);
  let prev = appl.indexOf(true);
  for (let i = prev + 1; i < N; i++) {
    if (!appl[i]) continue;
    const firstUp = b.events.find((e) => e.ramp === db.ramps[i].key);
    const used = !!firstUp;
    const xd = used ? Math.max(x0 + 14, Math.min(x1 - 14, X(firstUp.d))) : Math.max(x0 + 14, Math.min(x1 - 14, X(TODAY)));
    ladder(svg, xd, Y(i, xd) + GH / 2, Y(prev, xd) - GH / 2, used);
    prev = i;
  }

  db.ramps.forEach((R, i) => girder(svg, b, R, i, st[i], { x0, x1, X, Y, W }));

  // today
  const xt = X(TODAY);
  el("line", { x1: xt, y1: TOP - 18, x2: xt, y2: H - 6, stroke: "#ffffff", "stroke-width": 0.8, "stroke-dasharray": "3 3", opacity: 0.55 }, svg);
  const tt = el("text", { class: "today-t", x: xt, y: TOP - 21, "text-anchor": "middle" }, svg);
  tt.textContent = `today ${fmt(TODAY).slice(0, -5)}`;

  // events
  db.ramps.forEach((R, i) => events(svg, b, R, i, { X, Y, zoom }));

  // the institution at the top (an original pixel ape), with its replies stacked beside it; the climber on the highest rung reached
  const replies = b.events.filter((e) => e.dir === "r" && !e.via).length;
  const kx = x1 - 34, ky = Y(N - 1, x1 - 34) - GH / 2 - 30;
  ape(svg, kx, ky);
  for (let k = 0; k < Math.min(replies, 6); k++) barrel(svg, kx - 12 - (k % 3) * 9, ky + 22 - Math.floor(k / 3) * 9, 1);
  const lbl = el("text", { class: "kong-t", x: x1 - 4, y: ky - 6, "text-anchor": "end" }, svg);
  lbl.textContent = `${b.short || b.name} · ${replies} repl${replies === 1 ? "y" : "ies"}`;
  if (replies) {
    const g = el("g", { class: "roll", style: `--roll:${-(x1 - x0 - 80)}px` }, svg);
    barrel(g, kx - 4, Y(N - 1, kx - 4) - GH / 2 - 4.5, 1);
  }
  let top = -1, lastE = null;
  b.events.forEach((e) => { const k = db.ramps.findIndex((r) => r.key === e.ramp); if (k > top || (k === top && e.t > lastE.t)) { top = k; lastE = e; } });
  if (lastE) { const cx = Math.max(x0 + 6, Math.min(x1 - 50, X(lastE.d))); climber(svg, cx + 8, Y(top, cx + 8) - GH / 2 - 15); }

  const sc = $("#ramps-scroll");
  if (zoom > 1) sc.scrollLeft = Math.max(0, (xt / W) * sc.scrollWidth - sc.clientWidth * 0.7);
}

function girder(svg, b, R, i, s, { x0, x1, X, Y, W }) {
  const g = el("g", { class: "ramp" }, svg);
  const ya = Y(i, x0), yb = Y(i, x1);
  const applicable = b.ramps[i].applicable;
  const col = { overdue: "#c0363b", waiting: "#c27d10", replied: "#75649f", withdrawn: "#8e9199", open: "#2c3e6e", na: "url(#hatchR)" }[s];
  const pts = `${x0},${ya - GH / 2} ${x1},${yb - GH / 2} ${x1},${yb + GH / 2} ${x0},${ya + GH / 2}`;
  el("polygon", { points: pts, fill: col, stroke: s === "open" ? "#5a7bd8" : "#000", "stroke-width": s === "open" ? 0.8 : 0.4, "stroke-dasharray": s === "open" ? "4 2" : null }, g);
  if (applicable) {
    // girder lattice: alternating struts, the arcade look
    const n = Math.round((x1 - x0) / 9);
    let d = "";
    for (let k = 0; k < n; k++) {
      const xa = x0 + (k * (x1 - x0)) / n, xb = x0 + ((k + 1) * (x1 - x0)) / n;
      const yta = Y(i, xa) - GH / 2 + 1.2, ytb = Y(i, xb) - GH / 2 + 1.2, yba = Y(i, xa) + GH / 2 - 1.2, ybb = Y(i, xb) + GH / 2 - 1.2;
      d += k % 2 ? `M${xa} ${yta}L${xb} ${ybb}` : `M${xa} ${yba}L${xb} ${ytb}`;
    }
    el("path", { d, stroke: "rgba(0,0,0,.35)", "stroke-width": 0.9, fill: "none" }, g);
  }
  // date placemarkers on every girder: a tick each month, a taller tick and the year at each new year, quarter letters
  for (let y = 2025; y <= 2027; y++) {
    for (let m = 0; m < 12; m++) {
      const d = `${y}-${String(m + 1).padStart(2, "0")}-01`, x = X(d), yy = Y(i, x);
      const big = m === 0, q = m % 3 === 0;
      el("line", { x1: x, y1: yy - GH / 2, x2: x, y2: yy + GH / 2 + (big ? 4 : q ? 2 : 0), stroke: big ? "#f3e6c2" : "rgba(255,255,255,.35)", "stroke-width": big ? 0.9 : 0.5 }, g);
      if (big) { const t = el("text", { class: "yr", x: x + 2, y: yy + 2.4 }, g); t.textContent = y; }
      else if (q && W > 500) { const t = el("text", { class: "q", x: x + 1.5, y: yy + 2 }, g); t.textContent = `Q${m / 3 + 1}`; }
    }
  }
  // label under the girder's left end
  const yl = Y(i, x0) + GH / 2 + 10;
  const lab = el("text", { class: "ramp-lbl", x: x0 + 1, y: yl }, g);
  lab.textContent = `${i + 1} ${R.label}`;
  const used = b.events.filter((e) => e.ramp === R.key);
  const out = used.filter((e) => e.dir === "s").length, back = used.filter((e) => e.dir === "r").length;
  const st = el("text", { class: "ramp-st", x: x0 + 1 + lab.getComputedTextLength?.() + 5 || 120, y: yl, fill: statusInfo(s).colour }, g);
  st.textContent = `${statusInfo(s).label}${used.length ? ` · ${out} out · ${back} back` : ""}`;
  const hit = el("rect", { class: "hit", x: x0, y: yl - 9, width: 240, height: 12, tabindex: 0, role: "button", "aria-label": `${R.label}: ${statusInfo(s).label}` }, g);
  const open = () => openCell(b, i);
  hit.addEventListener("click", open);
  hit.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); open(); } });
  // the statutory clock still running (or run out) on this ramp
  const clocks = new Map();
  for (const e of used) if (e.dir === "s" && e.due) clocks.set(e.thread, e);
  for (const [thread, e] of clocks) {
    const replyReceived = used.some((x) => x.thread === thread && x.dir === "r" && !x.auto && x.t > e.t);
    const later = used.some((x) => x.thread === thread && x.dir === "s" && x.wd && x.t > e.t);
    if (replyReceived || later) continue;
    const x = X(e.due), yy = Y(i, x), late = TODAY > e.due;
    const m = el("g", { transform: `translate(${x} ${yy + GH / 2 + 1})` }, g);
    el("path", { d: "M0 0L3.2 5.5H-3.2Z", fill: late ? "#e5484d" : "#f0a020", stroke: "#000", "stroke-width": 0.4 }, m);
    el("title", {}, m).textContent = `${late ? "Overdue since" : "Reply due by"} ${fmt(e.due)} — ${e.s}`;
  }
}

function events(svg, b, R, i, { X, Y, zoom }) {
  const list = b.events.filter((e) => e.ramp === R.key);
  if (!list.length) return;
  const bucket = 7.5; // px of girder per stack
  const stacks = new Map();
  for (const e of list) {
    const k = Math.round(X(e.d) / bucket);
    if (!stacks.has(k)) stacks.set(k, []);
    stacks.get(k).push(e);
  }
  for (const [k, es] of stacks) {
    const x = k * bucket, yTop = Y(i, x) - GH / 2;
    const g = el("g", { class: "ico", tabindex: 0, role: "button", "aria-label": `${es.length} email${es.length > 1 ? "s" : ""}, ${fmt(es[0].d)}` }, svg);
    es.slice(0, 3).forEach((e, j) => icon(g, e, x, yTop - 5 - j * 8.5));
    if (es.length > 3) { const t = el("text", { class: "more", x: x, y: yTop - 5 - 3 * 8.5 + 1, "text-anchor": "middle" }, g); t.textContent = `+${es.length - 3}`; }
    el("rect", { class: "hit", x: x - 4.5, y: yTop - 32, width: 9, height: 32 }, g);
    const open = () => openEvents(b, R, es);
    g.addEventListener("click", open);
    g.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); open(); } });
  }
}

function icon(g, e, x, y) {
  if (e.dir === "s") {
    if (e.wd) return flag(g, x, y, "#ffffff");
    const fill = e.via ? "#ffe7a3" : "#d7e5ff";
    el("rect", { x: x - 4, y: y - 3, width: 8, height: 5.6, rx: 0.6, fill, stroke: e.rs ? "#8e82ba" : "#1b2a4a", "stroke-width": e.rs ? 1.2 : 0.6 }, g);
    el("path", { d: `M${x - 4} ${y - 3}L${x} ${y}L${x + 4} ${y - 3}`, fill: "none", stroke: "#1b2a4a", "stroke-width": 0.6 }, g);
  } else {
    if (e.wd) return flag(g, x, y, "#9aa0aa");
    barrel(g, x, y, e.auto ? 0.4 : 1, e.via);
  }
}
function barrel(g, x, y, op = 1, star) {
  const b = el("g", { opacity: op }, g);
  el("rect", { x: x - 3.6, y: y - 3.4, width: 7.2, height: 6.8, rx: 2.2, fill: "#b8692a", stroke: "#4a2509", "stroke-width": 0.6 }, b);
  el("line", { x1: x - 3.6, y1: y - 1.3, x2: x + 3.6, y2: y - 1.3, stroke: "#4a2509", "stroke-width": 0.7 }, b);
  el("line", { x1: x - 3.6, y1: y + 1.3, x2: x + 3.6, y2: y + 1.3, stroke: "#4a2509", "stroke-width": 0.7 }, b);
  if (star) el("circle", { cx: x + 3.2, cy: y - 3.2, r: 1.4, fill: "#ffd34d" }, b);
}
function flag(g, x, y, c) {
  el("line", { x1: x - 2.5, y1: y - 4, x2: x - 2.5, y2: y + 3.5, stroke: "#ddd", "stroke-width": 0.8 }, g);
  el("path", { d: `M${x - 2.5} ${y - 4}L${x + 3.5} ${y - 2.3}L${x - 2.5} ${y - 0.6}Z`, fill: c, stroke: "#555", "stroke-width": 0.3 }, g);
}
function ladder(svg, x, yTop, yBot, used) {
  const g = el("g", { opacity: used ? 0.95 : 0.55 }, svg);
  const dash = used ? null : "2 2";
  el("line", { x1: x - 3, y1: yTop, x2: x - 3, y2: yBot, stroke: "#4fd1e0", "stroke-width": 0.9, "stroke-dasharray": dash }, g);
  el("line", { x1: x + 3, y1: yTop, x2: x + 3, y2: yBot, stroke: "#4fd1e0", "stroke-width": 0.9, "stroke-dasharray": dash }, g);
  for (let y = yTop + 3; y < yBot - 1; y += 4) el("line", { x1: x - 3, y1: y, x2: x + 3, y2: y, stroke: "#4fd1e0", "stroke-width": 0.7, "stroke-dasharray": dash }, g);
}
// original pixel sprites (not any existing game character)
function pix(svg, x, y, rows, pal, s = 2) {
  const g = el("g", { transform: `translate(${x} ${y})` }, svg);
  rows.forEach((row, j) => [...row].forEach((ch, i) => { if (pal[ch]) el("rect", { x: i * s, y: j * s, width: s + 0.05, height: s + 0.05, fill: pal[ch] }, g); }));
  return g;
}
function ape(svg, x, y) {
  const sprite = el("g", { class: "ape-sprite" }, svg);
  pix(sprite, x - 12, y, [
    "....kkkkk....",
    "...kkkkkkk...",
    "..kkfffffkk..",
    "..kfwkfkwfk..",
    "..kffffffk...",
    ".kkkfmmmfkkk.",
    "kkkkkkkkkkkkk",
    "kkfkkkkkkkfkk",
    "kkf.kkkkk.fkk",
    "ff..kkkkk..ff",
    "...kkk.kkk...",
    "..kkk...kkk..",
  ], { k: "#3b2f2a", f: "#a8846b", w: "#ffffff", m: "#5a2a22" }, 2);
  return sprite;
}
function climber(svg, x, y) {
  const sprite = el("g", { class: "climber-sprite" }, svg);
  pix(sprite, x - 5, y, [
    "..hhh..",
    ".hhhhh.",
    "..sss..",
    "..sss..",
    ".bbbbb.",
    "sbbbbbs",
    ".bbbbb.",
    ".nn.nn.",
  ], { h: "#d9c27a", s: "#f1c9a5", b: "#2f5aa8", n: "#1b1f2a" }, 1.8);
  return sprite;
}

/* ---------------------------------------------------------------------------------------------------------- lists */
function renderHead() {
  const b = bodies[sel];
  const c = {};
  b.st.forEach((s) => (c[s] = (c[s] || 0) + 1));
  const order = ["overdue", "waiting", "replied", "withdrawn", "open", "na"];
  $("#inst-head").innerHTML = `<h2>${b.n}. ${esc(b.name)}</h2>
    <p>${esc(TYPE_LABEL[b.type] || b.type)}${b.regime ? ` · ${esc(b.regime)}` : ""} · ${b.sent} sent · ${b.recv} received · ${fmt(b.first)} – ${fmt(b.last)}</p>
    <div class="chips">${order.filter((s) => c[s]).map((s) => `<span class="chip ${s}">${c[s]} ${statusInfo(s).label.toLowerCase()}</span>`).join("")}</div>`;
  location.replace(`#${b.slug}`);
}
function renderLines() {
  const b = bodies[sel];
  const parts = db.ramps.map((R, i) => {
    const s = b.st[i], list = b.events.filter((e) => e.ramp === R.key);
    const open = s === "overdue" ? " open" : "";
    const items = [...list].reverse().map((e) => `<li><span class="dir ${e.dir}">${e.dir === "s" ? "SENT" : e.auto ? "AUTO" : "REPLY"}</span>${fmt(e.d)} · <a href="${catUrl(e.id)}">${esc(e.s || "(no subject)")}</a>${e.via ? ` <em>(via ${esc(e.via)})</em>` : ""}${e.wd ? " · withdrawal" : ""}${e.rs ? " · resumed" : ""}${e.due ? ` · reply due ${fmt(e.due)}` : ""}</li>`).join("");
    return `<details${open}><summary><b>${i + 1} ${esc(R.label)}</b><span style="color:${statusInfo(s).colour}">${statusInfo(s).label}${list.length ? ` · ${list.length}` : ""}</span></summary>
      <p class="basis">${esc(b.ramps[i].basis)}</p>${items ? `<ol reversed>${items}</ol>` : `<p class="none">${s === "na" ? "Not available for this kind of body." : "No email on this option yet."}</p>`}</details>`;
  });
  $("#lines").innerHTML = parts.reverse().join("");
}
function renderLegend() {
  const sw = (c, o = "") => `<svg viewBox="0 0 16 16"><rect x="1" y="4" width="14" height="8" rx="1" fill="${c}" ${o}/></svg>`;
  const items = [
    [sw("#e5484d"), "Overdue"], [sw("#f0a020"), "Awaiting reply"], [sw("#8e82ba"), "Reply received · not assessed"], [sw("#c9ccd2"), "Withdrawn"],
    [sw("#26365f", 'stroke="#5a7bd8" stroke-dasharray="3 2"'), "Open option"], [sw("#2a2e35"), "Not available"],
    [`<svg viewBox="0 0 16 16"><rect x="3" y="4.5" width="10" height="7" fill="#d7e5ff" stroke="#1b2a4a"/><path d="M3 4.5L8 8.5L13 4.5" fill="none" stroke="#1b2a4a"/></svg>`, "Email sent"],
    [`<svg viewBox="0 0 16 16"><rect x="3.5" y="3.5" width="9" height="9" rx="3" fill="#b8692a" stroke="#4a2509"/><line x1="3.5" y1="6.5" x2="12.5" y2="6.5" stroke="#4a2509"/><line x1="3.5" y1="9.5" x2="12.5" y2="9.5" stroke="#4a2509"/></svg>`, "Reply (faint: automatic)"],
    [`<svg viewBox="0 0 16 16"><line x1="5" y1="2" x2="5" y2="14" stroke="#ddd"/><path d="M5 2L13 4.5L5 7Z" fill="#fff"/></svg>`, "Withdrawal"],
    [`<svg viewBox="0 0 16 16"><path d="M8 8L12 15H4Z" fill="#e5484d" stroke="#000" stroke-width=".5"/></svg>`, "Statutory deadline"],
    [`<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="3" fill="#ffd34d"/></svg>`, "Raised via a regulator or MP"],
  ];
  $("#legend").innerHTML = items.map(([s, t]) => `<li>${s}${t}</li>`).join("");
}

/* ---------------------------------------------------------------------------------------------------------- sheet */
function nextHint(b, i, s, list) {
  const later = db.ramps.slice(i + 1).map((R, k) => ({ R, k: i + 1 + k })).filter(({ k }) => b.ramps[k].applicable);
  const nxt = later.find(({ k }) => b.st[k] === "open");
  const lastS = [...list].reverse().find((e) => e.dir === "s");
  const lastR = [...list].reverse().find((e) => e.dir === "r" && !e.auto);
  const clock = [...list].reverse().find((e) => e.dir === "s" && e.due);
  switch (s) {
    case "overdue": return `No substantive reply is recorded since ${fmt(clock?.d)}; the statutory time ran out on ${fmt(clock?.due)}.${nxt ? ` Next option on the climb: ${nxt.R.label.toLowerCase()}.` : ""}`;
    case "waiting": return clock && clock.due >= TODAY ? `Awaiting a reply; the statutory time runs to ${fmt(clock.due)}.` : `Awaiting a reply to the message of ${fmt(lastS?.d)} (no statutory clock on this line).`;
    case "replied": return `A non-automatic reply arrived on ${fmt(lastR?.d)}. This board cannot establish whether each question was answered or disclosure was complete.${nxt ? ` If the reply is incomplete or refuses information, the next option is ${nxt.R.label.toLowerCase()}.` : ""}`;
    case "withdrawn": return `Closed by the requester on ${fmt(lastS?.d)}. This is not the institution's outcome; the line can be resumed or refiled.`;
    case "open": return "Available for this body and not used yet.";
    default: return "This option does not apply to this kind of body.";
  }
}
function openCell(b, i) {
  const R = db.ramps[i], s = b.st[i], list = b.events.filter((e) => e.ramp === R.key);
  const threads = new Set(list.map((e) => e.thread)).size;
  const refs = [...new Set(list.flatMap((e) => e.refs || []))];
  show(`<p class="k">${b.n}. ${esc(b.name)}</p><h3 id="sheet-title">${i + 1} · ${esc(R.label)}</h3>
    <p><span class="chip ${s}">${statusInfo(s).label}</span> ${esc(statusInfo(s).long)}.</p>
    <p>${esc(nextHint(b, i, s, list))}</p>
    <p class="k">Legal or practical basis</p><p>${esc(b.ramps[i].basis)}</p>
    ${list.length ? `<p class="k">On this option</p><p>${list.filter((e) => e.dir === "s").length} sent · ${list.filter((e) => e.dir === "r").length} received · ${threads} conversation${threads > 1 ? "s" : ""}${refs.length ? ` · refs ${esc(refs.slice(0, 8).join(", "))}` : ""}</p>
    <ul>${[...list].reverse().slice(0, 12).map((e) => `<li>${fmt(e.d)} · ${e.dir === "s" ? "sent" : e.auto ? "automatic reply" : "reply"} · <a href="${catUrl(e.id)}">${esc(e.s)}</a></li>`).join("")}</ul>` : ""}
    <button type="button" class="chip" id="go-climb">Show ${esc(b.short || b.name)}'s climb</button>`);
  $("#go-climb")?.addEventListener("click", () => { hide(); $(".climb").scrollIntoView({ behavior: "smooth" }); });
}
function openEvents(b, R, es) {
  show(`<p class="k">${esc(b.name)} · ${esc(R.label)}</p><h3 id="sheet-title">${es.length > 1 ? `${es.length} emails around ${fmt(es[0].d)}` : fmt(es[0].d)}</h3>
    ${es.map((e) => `<div>
      <p><span class="dir ${e.dir}">${e.dir === "s" ? (e.wd ? "WITHDRAWAL" : e.rs ? "RESUMED" : "SENT") : e.wd ? "CONFIRMED" : e.auto ? "AUTOMATIC" : "REPLY"}</span> ${fmt(e.d)}${e.via ? ` · via ${esc(e.via)}` : ""}</p>
      <p>${esc(e.s || "(no subject)")}</p>
      ${e.refs?.length ? `<p class="k">References</p><p>${esc(e.refs.join(", "))}</p>` : ""}
      ${e.due ? `<p>${TODAY > e.due ? "Statutory time ran out" : "Reply due by"} ${fmt(e.due)} (worked out from the email date).</p>` : ""}
      <a class="btn" href="${catUrl(e.id)}">Open ${esc(e.id)} in the catalogue</a></div>`).join('<hr style="border:0;border-top:1px solid var(--line);margin:14px 0">')}`);
}
let lastFocus = null;
function show(html) { lastFocus = document.activeElement; $("#sheet-body").innerHTML = html; $("#sheet").hidden = false; $("#sheet-x").focus(); }
function hide() { $("#sheet").hidden = true; lastFocus?.focus?.(); }

/* ------------------------------------------------------------------------------------------------------- controls */
function choose(i, scroll) {
  sel = (i + bodies.length) % bodies.length;
  $("#inst").value = String(sel);
  renderWheel(); renderHead(); renderRamps(); renderLines();
  if (scroll) $(".climb").scrollIntoView({ behavior: "smooth", block: "start" });
}
function setupControls() {
  const sel_ = $("#inst");
  const byGroup = new Map();
  bodies.forEach((b, i) => { if (!byGroup.has(b.group)) byGroup.set(b.group, []); byGroup.get(b.group).push([b, i]); });
  sel_.innerHTML = db.groups.filter((g) => byGroup.has(g)).map((g) => { const list = byGroup.get(g); return `<optgroup label="${esc(g)} (${list.length})">${list.map(([b, i]) => `<option value="${i}">${b.n}. ${esc(b.name)}${b.st.includes("overdue") ? " — overdue" : ""}</option>`).join("")}</optgroup>`; }).join("");
  sel_.addEventListener("change", () => choose(+sel_.value));
  $("#prev").addEventListener("click", () => choose(sel - 1));
  $("#next").addEventListener("click", () => choose(sel + 1));
  document.querySelectorAll(".zoom button").forEach((bt) => bt.addEventListener("click", () => {
    zoom = +bt.dataset.zoom;
    document.querySelectorAll(".zoom button").forEach((x) => x.setAttribute("aria-pressed", String(x === bt)));
    renderRamps();
  }));
  $("#sheet-x").addEventListener("click", hide);
  $("#sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") hide(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#sheet").hidden) hide(); });
}

load().then(() => {
  const want = decodeURIComponent(location.hash.slice(1));
  const hit = bodies.findIndex((b) => b.slug === want || slug(b.name) === want);
  // default: the body with the most overdue lines, else the busiest
  const score = (b) => b.st.filter((s) => s === "overdue").length * 1000 + b.sent + b.recv;
  sel = hit >= 0 ? hit : bodies.reduce((best, b, i) => (score(b) > score(bodies[best]) ? i : best), 0);
  renderTally(); renderLegend(); setupControls(); choose(sel);
}).catch((e) => {
  $("#fresh").textContent = `The Dartboard database could not be loaded (${e.message}).`;
});
