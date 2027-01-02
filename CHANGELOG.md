## Unreleased — 2 January 2027

### Fixed
- Exclude append rows that reuse an existing EV identifier for a different Gmail message; expose the conflicting EV IDs in generated DB exclusions rather than silently creating duplicate evidence IDs.
- Preserve message-ID deduplication for repeated copies of the same email.
- Map the `Church of England Archives` sender label to the canonical Lambeth Palace Library institution, so the 30 December transfer-schedule follow-up is included in the correct institutional timeline.
- Add regression tests for append conflicts and the archive alias.

### Safeguards
- No email bodies, private addresses or attachment contents are added.
- Conflicting records remain excluded pending a controlled ID reconciliation; no existing catalogue ID is reassigned.

## [1.2.2] - 2026-12-30

### Fixed
- Replace the release guard's hard-coded append-file row counts with schema, field-shape, unique-ID and monotonically increasing evidence-ID checks.
- Retry transient catalogue download failures and print the verified row count and ID range for each append file.
- Run validation/build checks on pull requests without creating a release from a pull-request event.

### Safeguards
- Keep the catalogue metadata-only; no email bodies, private addresses or attachment contents are added.
- Preserve fail-closed behaviour if catalogue data cannot be retrieved or validated.

## [1.2.1] - 2026-12-29

### Fixed
- Replace the misleading “Answered” status with “Reply received · not assessed”. A later non-automatic reply is a correspondence event, not proof that every question was answered or that disclosure was complete.
- Use a neutral status colour for replies pending question-level verification.
- Distinguish the catalogue last-updated date, latest email date, generated snapshot date and visitor's projected status date.
- Add a prominent explanation that this public metadata board is not a question-by-question adjudication or a live inbox.
- State the monthly MP digest limit and the need to verify statutory regimes, receipt dates and valid extensions before acting on clocks.

### Safeguards
- Preserve the dated public metadata-only catalogue source. No private email bodies, private addresses or attachment contents are added.
- Silence, an incomplete reply or a not-held response is not represented as an admission or finding of wrongdoing.

## [1.0.5] - 2026-12-03

### Added
- Publish an alternate OpenAPI document at `api-spec.json` and a JSON resource directory at `resources.json` as a stable HTTP-agent endpoint.
- Add the new paths to the machine index, WebMCP manifest, LLM guide, page links and release validation.

### Fixed
- Verify every agent-facing file exists and every JSON resource parses before release, rather than relying on a successful page build alone.

### Safeguards
- Read-only, metadata-only publication remains unchanged. No private email addresses, message bodies, attachment contents or mailbox credentials are exposed.

## [1.2.0] - 2026-12-26

### Totals reconciled
- Email domains for registered bodies are aliased to those bodies; unregistered names/domains are an explicit remainder, not separate institutions. Duplicate Modern Records Centre entry merged.
- Header states evidence date and that status is projected to today from that evidence. Sent/received show unique messages, institution attributions and remainder. Every dropdown group is labelled on the board sector.

## [1.0.4] - 2026-12-03

### Updated
- Thread-level audit adds 38 previously omitted messages (EV-2466–EV-2503): 15 received and 23 sent across 24 Great House Farm correspondence threads.
- The targeted backfill across append parts 28–32 contains 49 received and 38 sent messages (87 additions in total).
- Include earlier preservation-notice responses from Landmark Chambers, Archaeology Data Service and the University of Warwick Modern Records Centre; ITV Wales and National Library of Wales replies; Vale Council's confirmation that the scrutiny request would be reopened; and related delivery-failure notices.
- Record resumed correspondence to the Cabinet Office, Victorian Society, BT Archives, Arts Council, Vale Council, Heneb, MP, MoJ, GLD, DCMS, Cardiff County Court, ITV and Cotswold Archaeology.
- Add four self-directed research emails to the central catalogue with no institution association; they remain off the institution board.

### Added
- Institution register entries for DCMS, Falcon Chambers, Hudson Sandler, Landmark Chambers and the University of Warwick Modern Records Centre.

### Safeguards
- Master catalogue remains authoritative; public board remains a generated view.
- Metadata only. No private addresses, message bodies or attachment contents are published.
- Machine resources remain read-only.

## [1.0.3] - 2026-12-03

### Updated
- Backfill eight additional received emails (EV-2458–EV-2465) after reconciling the Gmail inbox against the central master index and append parts 26–30.
- The public board now includes 34 newly received and 15 sent messages across append parts 26–31 (49 additions in total), without exposing message bodies, private addresses or attachment contents.
- Release checks now require and validate append part 31 before building.

### Added
- Explicit agent-facing WebMCP manifest with tool input schemas, read-only flags, bridge URL and transport limitation.
- OpenAPI coverage for the JSON database, agent index, LLM guide and WebMCP manifest.
- App-level robots.txt and sitemap.xml, plus visible machine-readable links on the page.

### Fixed
- Version in the generated OpenAPI document follows the release version rather than remaining hard-coded.
- Clarify that WebMCP is registered by the estate's first-party browser bridge; no remote MCP-over-HTTP server is claimed.

### Safeguards
- The central email catalogue remains authoritative; the Dartboard remains a generated view.
- Agent access remains read-only and metadata-only.

## [1.0.2] - 2026-12-03

### Updated
- Backfill 26 newly received messages (EV-2417–EV-2430 and EV-2441–EV-2452) dated 1–3 December 2026 and 15 sent enquiries/supplements (EV-2431–EV-2440 and EV-2453–EV-2457) dated 1–2 December into the central master catalogue.
- Add the corresponding institutions to the Dartboard register, with NPCC's limited designated-function FOIA scope and unconfirmed Data Unit Wales status kept explicit.
- Rebuild from append parts 26–30 so all 41 newly reconciled messages appear on the board without duplicating prior messages.

### Added
- Public machine-readable agent index at `/dartboard/agent-index.json`.
- Read-only static JSON API at `/dartboard/data/dartboard-db.json`, documented by `/dartboard/openapi.json`.
- `/dartboard/llms.txt` and a WebMCP resource manifest at `/dartboard/mcp.json`.
- Central WebMCP search/read tools for Dartboard correspondence and institution timelines.

### Safeguards
- Agent access is read-only. No mailbox credentials, private email addresses, message bodies or attachment contents are exposed.
- Snapshot, interpretation and legal-regime cautions remain visible; an acknowledgement is not treated as a substantive answer.

## [1.0.1] - 2026-12-01

### Fixed
- Corrective release: the initial v1.0.0 tag was cut before catalogue append parts 26–27 had landed. This release is rebuilt from the complete catalogue; the historical v1.0.0 tag is retained unchanged.
- Remote catalogue builds now begin probing at the first unmerged part, so append parts 26–27 are included.
- The release workflow verifies both 181-row append files and attaches the rebuilt static site and matching database.

# Changelog

## [1.0.0] - 2026-12-01

### The board, rebuilt
- **Dartboard with no gaps.** One slice per institution (95 bodies, grouped), one ring per escalation option. Every cell now has a state: overdue, awaiting reply, answered, withdrawn by the requester, open option (available, not yet used) or not available for that kind of body.
- **The climb.** Under the board, eight ramps per institution, bottom to top: preservation notice → request → chase · clarify · narrow → internal review → formal complaint → regulator → ombudsman · MP · Senedd → tribunal · court. Each ramp runs Jan 2025 → Dec 2027 with a tick every month and the year marked on the girder; ramps rise to the right, so 2025 sits low and 2027 high, with the institution at the top throwing its replies down as barrels.
- **Every email on its ramp, at its date.** Envelopes for emails sent, barrels for replies (faint for automatic replies and acknowledgements), white flags for withdrawals, a green border for requests to resume, gold dots where a line was raised through a regulator, ombudsman, MP or the Senedd. Each opens its catalogue entry. Red and amber markers show statutory deadlines (20 working days for FOI/EIR, one month for subject access) that have run out or are still running.
- **Ladders** show when each option was first used; dashed ladders at today show the next option still open.

### Data
- **Own database, built from the central catalogue.** `scripts/build-site.mjs` reads the catalogue's email index (plus any `index-append-*.json` rows not yet merged), builds `site/data/dartboard-db.json`, and copies the page. Fails closed if the catalogue cannot be read; a body missing from `config/institutions.json` is still drawn and flagged.
- **Catalogue brought up to date first.** 362 messages from 6 November to 1 December 2026 were added to the central catalogue (EV-2055 – EV-2416, parts 26 and 27) before this build.
- Statuses that depend on today's date are worked out in the visitor's browser, so the board never freezes a clock at build time.

### Release
- Static site served by the estate build at bucklerfamily.estate/dartboard/ (no Worker deploy needed, so the #36 credential blocker no longer holds the public page back).


## [Unreleased]

### Updated
- Record the National Library of Wales's 17 November 2026 response on the two 1974 Report Wales recordings; preserve the conflicting FOI/2026/16 and FOI/2026/17 references, link both catalogue entries, and keep the separate preservation action visibly unresolved.


## [0.1.0] - 2026-10-24

### Improved
- Add a consistent, high-contrast `:focus-visible` outline for links, buttons and form controls to make keyboard navigation easier to track.
- Respect the existing dark/brass design tokens; no case data or FOI statuses changed.

### Reviewed
- Read the static styles and public-record workflow documentation. Dynamic data correctness requires running the app and its existing tests in the deployment environment; this CSS-only change was not represented as a full runtime test.


## 24 November 2026 — snapshot and route caution
- Added an on-screen freshness and interpretation note to the main board. It surfaces the existing mailbox-sample and roadmap-as-of dates and warns that the app is not a live inbox, deadline monitor or current task register.
- Added mandatory source-thread, attachment, regime, recipient-policy and clock verification before acting on any automated label or route.
