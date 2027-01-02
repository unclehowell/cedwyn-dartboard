# Dartboard

## Intellectual property and licence authority

The trustee(s) from time to time of the Williams–Buckler Family Estate and Trust are the designated rights holders and sole licensing authority for original Family Materials and intellectual-property rights validly assigned to or otherwise vested in them on the trusts of the Family Estate. “Family Estate” is a collective description of the trust property and its trustees, not a separate incorporated legal person. DATRO CONSORTIUM LIMITED is not the rights holder, copyright owner, database-right holder or licensor. Any separate technical, hosting, administrative, payment-processing, merchant-of-record or data-controller service does not confer Family IP ownership or licensing authority.

This notice does not itself assign rights held by an individual author or contributor. Rights become vested in the Family Estate only through a valid written assignment or other legally effective transfer. Third-party components and records remain under their respective owners' rights and licences. See [LICENSE](LICENSE), [NOTICE](NOTICE), and the full [rights and licence terms](https://bucklerfamily.estate/licence/).

**Live:** https://bucklerfamily.estate/dartboard/.

## How it works (v1.2.1, 29 Dec 2026)

```
Gmail ──► central catalogue (unclehowell/bucklerfamily-estate, data/core/records/emails)
              │  index.json + index-append-*.json
              ▼
   node scripts/build-site.mjs  ──►  site/data/dartboard-db.json  (the Dartboard's own database)
              │                         + site/index.html, app.js, app.css
              ▼
   estate build (themes.json: build + dir "site")  ──►  bucklerfamily.estate/dartboard/
```

- `config/institutions.json` — the register of bodies: type (public / private / oversight) decides which ramps apply.
- `scripts/dartboard-db.mjs` — every rule (which ramp an email belongs to, statutory clocks, status of a line); shared by the build and the browser.
- `scripts/dartboard-db.test.mjs` — `npm run test:site`.
- `site-src/` — the page. `npm run build:site` builds `site/` (set `CATALOGUE_DIR` to use a local catalogue checkout).
- A merge to `main` is picked up by the estate's `split-repo-watch`, which rebuilds the site. Releases are tagged `v<.version>` with the built site and its database attached.
- Public agent resources: `/dartboard/agent-index.json`, `/dartboard/data/dartboard-db.json`, `/dartboard/api-spec.json`, `/dartboard/resources.json`, `/dartboard/llms.txt` and `/dartboard/mcp.json`. The estate WebMCP bridge registers read-only Dartboard search and institution-timeline tools in supporting browsers; static JSON/OpenAPI fetch is the HTTP-agent fallback. No remote MCP-over-HTTP endpoint is claimed.

The TanStack app under `src/` is the earlier version (still the source of the legacy `dartboard` Worker); it is kept for its research panels and is no longer the public page.


The Dartboard webapp of [cedwyn.bucklerfamily.estate](https://cedwyn.bucklerfamily.estate/dartboard/), in its own repository.

It was split out of `unclehowell/cedwyn` (branch `dartboard`) on 5 Nov 2026, because that repository holds about 290 branches
(~43 GB with history) and a job on one webapp should never need the rest. This repository is a few MB
(143 files, 5.4 MB at the split).

## Get the code

```
git clone --depth 1 https://github.com/unclehowell/cedwyn-dartboard.git
```

## Where to send changes (read this first)

The authoritative `split-repos.json` in `unclehowell/cedwyn` lists Dartboard as `mode: split-repo` and `deploy: repo`. **This repository's `main` branch is the app source of truth.**

1. Make app changes on a feature branch in this repository.
2. Open the pull request into this repository's `main`.
3. The estate build reads this repository directly for `deploy: repo` apps (see `tools/assemble.py` in `unclehowell/cedwyn`). It records the exact source commit and fails closed if the repository cannot be read.
4. The retained `dartboard` branch in `unclehowell/cedwyn` is a legacy copy, not the app's development or deployment source. The central `sync-split-repos` workflow excludes `deploy: repo` apps, and this repository's local mirror workflow must run only when the authoritative manifest explicitly says `mode: mirror`.

`SPLIT.json` records the source commit from the initial split; it is historical provenance, not a live sync indicator.

## Previews

Cloudflare Pages builds this repository itself (project `cedwyn-dartboard`): `main` at https://cedwyn-dartboard.pages.dev/ and every
branch or pull request at `https://<branch>.cedwyn-dartboard.pages.dev/`, with the link commented on the pull request.
`preview.yml` is the fallback route (wrangler with the secrets `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`, unset; it stops quietly).

## History before the split

The full history stays on the old branch: https://github.com/unclehowell/cedwyn/commits/dartboard

Latest commits on `dartboard` at the split:

| Date | Commit | Change |
| --- | --- | --- |
| 2026-10-30 | `73900e3` | Update Disclosure Dartboard through 30 Oct 2026 |
| 2026-10-27 | `129be5d` | Privacy: provenance and change-log lines reduced to sources; no working-process attributions |
| 2026-10-24 | `7943bd0` | docs(dartboard): add initial semantic changelog |
| 2026-10-24 | `3420244` | chore(dartboard): establish semantic version 0.1.0 |
| 2026-10-24 | `dd45d56` | fix(dartboard): add consistent keyboard focus indicators |
| 2026-10-24 | `2daae56` | dartboard: archaeology timeline 30 → 39 records from the research chronology — St Dochdwy’s (c. 650), the 1974 |
| 2026-10-23 | `2e3f1b7` | dartboard: archaeology timeline 29 Apr 1994 entry carries the Echo's free archive-preview line on the burial g |
| 2026-10-23 | `e1ae749` | dartboard: archaeology timeline +7 dated records from the media register (1980 Neath Guardian, 1993 and 29 Apr |
| 2026-10-23 | `303e928` | dartboard: Hive draft tier badge on each body's roadmap lane ("Draft: IN REVIEW / READY TO SEND / …", links to |
| 2026-10-23 | `9b9b4f5` | dartboard: neutral fee marker wording (£ fee asked) |
| 2026-10-23 | `9e5b787` | dartboard: neutral £ key and comment (fee asked) |
| 2026-10-23 | `4a0f23c` | dartboard: neutral wording on the free GOV.UK property search step |

Never force-push; never delete the old branch.


## Catalogue merge safeguards — 2 January 2027

The build reads the consolidated email index plus pending append files. It deduplicates identical Gmail message IDs and now excludes (with an explicit `excluded.idConflicts` warning) any append row that reuses an EV identifier already assigned to a different message. Do not silently reassign IDs or publish conflicting rows; resolve them through a metadata-only catalogue PR. The `Church of England Archives` correspondent alias resolves to the existing `Church of England archives (Lambeth Palace Library)` institution so its 30 December transfer-schedule follow-up is not left as an unknown domain.
