# Last Copy implementation plan

This is the original milestone plan. Follow [AGENTS.md](AGENTS.md) for current execution. The early milestones proceeded with Codex and AGY while Kiro was deferred. Kiro CLI work began on December 1 with the replay receipt. The [build log](docs/proof/build-log.md) and [Kiro record](docs/proof/kiro.md) distinguish observed work from planned gates.

**Goal:** a complete local migration and review workbench for a retired tool-lending archive, delivering LC-R01 to LC-R11 ([PRODUCT.md](PRODUCT.md)).

**Architecture:** a static web app with a bounded browser worker; pure adapters and a pure domain reducer; a portable case file; releases bound by a manifest ([ARCHITECTURE.md](ARCHITECTURE.md), [DATA-FLOW.md](DATA-FLOW.md)).

**Stack:** TypeScript, React, Vite, Web Worker, IndexedDB autosave, Vitest, Playwright and the current Node LTS (pinned in `.nvmrc`). Fixture tooling uses Python 3.12+ in a virtual environment with `dbf` and `dbfread`. PDF.js 4.2.67 or later, a zip library and any parser dependency are pinned in LC-01 or LC-05 on evidence.

## Original Kiro targets and observed status

Kiro use is a contest requirement. The table preserves the original goals and records where actual execution differed.

| ID | Original target | Observed status |
|---|---|---|
| K1 | Foundation and fixture steering during LC-01 | Kiro CLI added [project steering](.kiro/steering) on December 2. |
| K2 | Kiro specs before each LC-01 through LC-06 implementation | Early milestones used Codex and AGY. Kiro wrote the `replay-receipt`, `judge-evidence`, `release-hardening`, `legacy-intake`, and `archive-boundary-followup` specs before their source edits. It wrote `review-round-3` after drafting the December 4 source and tests. Kiro then wrote `review-round-4` before the Q1 tests and verifier fix. The follow-up implemented memo override recovery, catalogue scope disclosure, memo code-page sampling and shared journal validation. |
| K3 | Kiro IDE property tests for adapter coverage, decision validity and export round trips | The current review uses the installed CLI and repository fast-check tests. The IDE target is historical. |
| K4 | Fixture and focused test hooks | The fixture inventory and focused domain test hooks completed in a December 3 Kiro CLI session. [Observed startup record](docs/proof/kiro-hooks/2026-12-03-session-start.json) |
| K5 | Kiro implements one complete spec | Kiro CLI implemented the replay receipt, with independent verification by Codex and review by AGY. |
| K6 | Evidence records tool roles and observed runs | [Kiro evidence](docs/proof/kiro.md) |

The workspace hook definitions follow the [Kiro CLI hooks documentation](https://kiro.dev/docs/cli/hooks/). The remaining milestone schedules and gate language below are historical plans.

## Global constraints

- Exactly two supported profiles plus fallback B2, with the bounded type sets in ARCHITECTURE.md.
- Raw files and released snapshots are immutable. No legacy code executes, and no active PDF content renders.
- No claim of physical authenticity, repaired unknown data or certified decommissioning.
- This is new entrant work; pre-existing dependencies are disclosed.
- Full scope is kept across build slices.
- Local work only: deployment, pushes, account changes and publication need the user's explicit go-ahead.

## Schedule (PKT)

| Milestone | When | Builds | Gate reviewer |
|---|---|---|---|
| M0 Human actions | Nov 25-26 | User: Kiro sign-in, credit request, D2 confirmation (HANDOFF.md) | None |
| M1 = LC-01 | Nov 25-27 | Kiro (steering, spec, hooks) and Codex (fixture tooling) | AGY, plus user sign-off of the answer key |
| M2 = LC-02 | Nov 28-29 | Kiro (Profile A adapter, K5) and AGY (Profile B, memos, worker) | Codex |
| M3 = LC-03 and LC-04 | Nov 29-Dec 1 | Codex (LC-03), AGY (LC-04) | The other tool |
| DC1 demo checkpoint | Dec 1 | Headless Cedar Street replay plus a clickable review screen | User |
| M4 = LC-05 | Dec 1-2 | Codex | AGY |
| M5 = LC-06 | Dec 2-3 | AGY (UI) and Kiro (PBT runs, write-up evidence) | Codex or Claude |
| M6 = LC-07 | Dec 3-4 | User and Codex, with local verification of the round-four release fix | AGY consultation and Claude gate review |

The builder assignments are D2 suggestions; the user may reassign. The hard limit is Dec 5 03:00 PKT.

**Critical path:** M0 → LC-01 B and C (answer key, Profile A fixtures) → Profile A adapter → LC-04 reconciler and decisions → LC-05 release and verify → review UI → video.

**Parallel after M1:** Profile B adapter, UI shell and tokens, report transcription UI, CI workflow (local), Kiro write-up (continuous).

## Gates and consultation

1. The builder logs evidence for every pass/fail check in `docs/proof/build-log.md`.
2. A reviewer using a different tool writes `docs/proof/gates/<task>.md`, marking each check met, unmet or unverified with its evidence path, and checks the Kiro floor.
3. The user accepts the gate. Unmet checks go to `docs/proof/open-issues.md` with an owner.
4. **AGY consultations** use a sanitized brief, a fresh empty scratch directory and `agy --disable-slash-commands --output-format json --print-timeout 240s` (procedure in [CLAUDE-REVIEW-PROMPT.md](CLAUDE-REVIEW-PROMPT.md)), and are recorded in CONSULTATION.md with raw text under `references/agy/`. They happen at three points:
   - the end of LC-01, on the parser approach;
   - before LC-04 code, for a contract freeze of digests, issue identity and labels;
   - before submission, for verification.

## Task briefs

### LC-01 Tool and corpus proof

**Goal:** prove three things before choosing a parser:

- Kiro works for the real build.
- Both profiles can be produced and read by tools independent of Last Copy, matched against an answer key written first.
- Dependencies can be chosen on evidence.

**Prerequisites:** M0 under way; D2 confirmed. **Kiro spec:** `lc-01-corpus`.

**A. Repository and Kiro setup.**
- `git init` locally, with no remote.
- `.gitignore` (dependencies, builds, `.venv`, test output; `.kiro/` stays tracked).
- `LICENSE` (MIT per D9), `.nvmrc`, and a `package.json` with TypeScript, Vitest and scripts: `test`, `typecheck`, `fixtures:build`, `fixtures:verify`, `check:answer-key`.
- In Kiro: the K1 steering, the LC-01 spec, and the K4 hooks.
- First `docs/proof/kiro.md` entry from the human actions.

**B. Answer key.**
- Write `fixtures/golden/cedar-street/ledger/` exactly as specified in FIXTURES.md: `loans.csv`, `catalogue.csv`, `report-lines.csv`, `decisions.json`, `expected.json`, and `README.md` with the sign-off line.
- Add the variant ledgers, decisions and `expected.json` files.
- Part C completes every `expected-adapter.json` from header arithmetic and the mutation specifications, following FIXTURES.md independence rule 1.
- Generate `fixtures/ANSWER-KEY.sha256`.

The user signs off the whole answer key, and it is committed before any `src/formats/` file exists.

**C. Fixtures.** Build everything in `tools/fixtures/` (requirements pinned) per FIXTURES.md:

- golden Profile A and B tables;
- the report PDF (text layer, no scripts);
- the variant inputs and all negatives N1-N8, including N2c and N4c;
- `verify_oracle.py` (dbfread equals the ledger), `verify_structure.py` (defining bytes of each negative) and `check_ledger.py` (the counts in FIXTURES.md);
- `fixtures/MANIFEST.sha256`.

**D. Capability matrix.** Write `docs/proof/capabilities.md`. For each profile, include one row each for version bytes, header fields, every field type, memo format, null flags, the T layout and each code page. Columns: supported or not, two sources, fixture ID and notes. Resolve every *verify* item in ARCHITECTURE.md and FIXTURES.md, and record the conflict on the Microsoft v=vs.90 page.

**E. Dependency decision.** Write `docs/proof/dependencies.md`.
- Using a Vitest harness in `tests/bakeoff/`, compare hand-written adapters with at most two maintained, browser-compatible npm DBF readers on the golden and negative fixtures. Criteria: browser use, byte locators, retained deleted rows, both memo formats, raw-byte access, license and maintenance.
- Run a PDF.js spike (4.2.67 or later, `isEvalSupported: false`) that extracts the 18 report lines and the total from the report fixture.
- Record every license.

**Pass/fail checks**

1. `docs/proof/kiro.md` records the sign-in route, surfaces, models and credit status, including when the form was submitted, without identifiers. If Kiro access is still not working by the end of Nov 27, this check fails and the user decides.
2. The K1 steering and the `lc-01-corpus` spec exist, were created in Kiro, and were committed before `tools/fixtures/` code.
3. Both K4 hooks have fired at least once, and each firing is logged.
4. `check_ledger.py` confirms FIXTURES.md's counts:
   - loans 24 → 16/3/0/5 before review and 18/3/2/1 after;
   - catalogue 32 → 30/0/2 before review and 30/1/1 after;
   - 18 report lines;
   - possible range 16-20 before review and 18-19 after.

   User sign-off is recorded, and the answer key's commit precedes every `src/formats/` file.
5. `npm run fixtures:verify` ends with 0 failures: the oracle equals the ledger on typed values, deletion flags, memo text and Profile B nulls, and every negative's defining bytes are asserted.
6. A clean rebuild reproduces `fixtures/MANIFEST.sha256` exactly.
7. Every supported capability cites two sources and a fixture. Every *verify* item is either resolved or marked unsupported.
8. `dependencies.md` states the decision with per-candidate fixture results. The PDF.js spike returns 18 lines and the total, and all licenses are recorded.

**Fallbacks**

- **Kiro unavailable:** parts B-E may continue, but LC-02 waits for the user's decision.
- **`dbf` cannot write Visual FoxPro nulls or memos:** use fallback B2 for Profile B, or write the null subset with a byte-level emitter checked by dbfread. Record the choice in `capabilities.md`. LC-R04 null evidence stays open.
- **The oracle disagrees with the ledger:** record the bytes in `open-issues.md`; the user decides.
- **The PDF.js spike fails:** use keyed ControlLines only. The LC-R05 text-layer path stays open.

**Unlocks:**
- LC-02: fixtures and parser decision;
- LC-03: report path;
- LC-04: ledger-based tests;
- final form of D3.

### LC-02 Intake, adapters and worker

**Kiro spec:** `lc-02-adapters`. Kiro executes the Profile A tasks (K5).

**Outputs:**
- `src/formats/`: `types.ts`, `header.ts`, `dbase3.ts`, `vfp.ts` (or `foxpro2.ts`), `memo-dbt.ts`, `memo-fpt.ts`, `pairing.ts`, `codepages/`;
- `src/worker/`: `intake.worker.ts`, `host.ts`;
- `tests/formats/`;
- `docs/proof/performance.md`.

**Pass/fail checks**

1. For golden A and golden B, the AdapterResult equals that profile's `expected-adapter.json`: field states, raw bytes, typed values, deletion flags, locators, memo text and pairing state.
2. N1-N8, including N2c and N4c, produce their expected coverage and diagnostics with locators, with no invented rows and no silent drops.
3. A Kiro IDE property-based test passes: the coverage identities in DATA-FLOW.md hold for random truncations and header-count edits of the golden files, so every byte is header, record, tail or EOF marker. Counterexamples are recorded (K3).
4. A header that claims lengths beyond the physical size never causes an allocation beyond the file. The adapter reads the complete records that exist and reports the rest (N1, N2a).
5. Cancelling mid-read publishes nothing, and a late result with an old nonce is discarded.
6. The CP437 and CP850 tables equal a vendored published mapping, with its source cited.
7. Heap use at 10,000 and 100,000 rows is recorded, and the limits are calibrated.

**Fallback:** Profile B may finish in parallel with LC-03, but no later than Dec 1; after that, switch to B2.

### LC-03 Mapping and control evidence

**Kiro spec:** `lc-03-mapping-control`.

**Outputs:**
- `src/domain/`: `mapping.ts`, `normalize.ts` (including alias normalization), `policy-evidence.ts`;
- `src/evidence/`: `report.ts`, `control-lines.ts`;
- `src/ui/setup/`: intake and mapping screens;
- `src/demo/`: the bundled Cedar Street case;
- the CSP in the built `index.html`.

LC-03 produces the inputs (mapping, policy evidence, ControlLines, scope). LC-04 raises the issues.

**Pass/fail checks**

1. The intake screen shows profile, version byte, counts and pairing state for each file, and pairing confirmation is recorded.
2. The preview picks one row per value class on golden and N7.
3. V2-O2 policy evidence reports 0 invalid values under both policies and lists R16 and R22 as rows that differ.
4. The T-014 code-page preview shows both decodes. The choice is recorded, and "leave undecoded" keeps the state undecoded.
5. A saved mapping is reused only when the schemaFingerprint matches.
6. ControlLines need confirmation whether keyed or proposed, and each carries independence `parser-independent`:
   - Cedar Street yields 18 lines plus the total;
   - V1 yields the total only;
   - V4's scope ANNEX is passed to the domain as the report scope.
7. Tests assert PDF.js 4.2.67 or later with `isEvalSupported: false`, and a CSP without `unsafe-eval`.
8. Comparison stays disabled until mapping, scope and both dates are confirmed (domain test).
9. Demo mode opens the Cedar Street case and resets it without touching any other case.

**Fallback:** if text-layer proposals fail, use keyed lines only.

### LC-04 Reconciliation, decisions and review

**Prerequisite:** AGY contract-freeze consultation recorded. **Kiro spec:** `lc-04-reconcile`.

**Outputs:**
- `src/domain/`: `reconcile.ts`, `rules/`, `issues.ts`, `decisions.ts`, `policies.ts`, `evidence.ts`, `digests.ts`, `labels.ts`, `rollforward.ts`, `sample.ts`;
- `src/ui/review/`;
- `src/ui/evidence/`: shelf-check and borrower-confirmation entry.

**Pass/fail checks**

1. Main fixture results match FIXTURES.md:
   - before review: 16/3/0/5, discrepant with 2 pending lines, range 16-20;
   - after DEC-1 to DEC-4 and P1: 18/3/2/1, catalogue 30/1/1, matched, range 18-19, label Reviewed with holds.
2. V2-O1 to V2-O4 each keep the cohort count at 18 and raise exactly the specified issues. V2-O2 is checked under both decision sets.
3. V1, V3, V4, V6a and V6b produce the issues, labels, comparison and roll-forward listed in FIXTURES.md. V6a and V6b evidence entered through the UI gives the same result.
4. V5 stales DEC-2 only and carries the other 5. V3 carries DEC-1, DEC-3b and P1 and stales DEC-2, DEC-3a and DEC-4.
5. Changing an unrelated display mapping carries every decision.
6. A commit against an old basis is rejected.
7. N5: a deletion-flagged row never becomes accepted or historical without a decision.
8. A Kiro IDE property-based test passes: for random row edits, a decision goes stale if and only if a cited row or a declared input changed (K3).
9. The review screen renders the summary strip and the treatments from DESIGN.md for the main fixture (Playwright screenshot).

### LC-05 Persistence, release and verification

**Kiro spec:** `lc-05-release`.

**Outputs:**
- `src/persistence/`: `case-file.ts`, `autosave.ts`, `lock.ts`;
- `src/export/`: `bundle.ts`, `jsonl.ts`, `csv.ts`, `handoff.ts`, `verification-sheet.ts`, `manifest.ts`;
- `src/verify/`: `integrity.ts`, `replay.ts`;
- `src/ui/release/`, `src/ui/verify/`;
- `tests/e2e/`.

**Pass/fail checks**

1. Every output parses back and the manifest lists every file. Integrity passes, and changing any byte makes integrity fail, naming the file.
2. Replay reproduces businessDigest across 2 runs in Chromium and in Firefox.
3. Case-file round trip: save, open and reattach by hash give an identical state. A file with the wrong hash is refused for reattach.
4. Kill the tab mid-commit and reopening shows the last committed revision. A second tab opens read-only. A simulated quota failure shows the banner and the download.
5. Cells that start with a formula trigger are escaped in `review.csv`.
6. Both printable files are correct:
   - `handoff.html` and `verification-sheet.html` contain no scripts and escape all source text;
   - A4 and Letter previews have no clipped columns, and the digests appear on page 1;
   - the sheet holds R20/T-099, R12 and two drawn rows for Profile A, or R20/T-099 and two drawn rows for Profile B, and is stable on replay.
7. Playwright records 0 network requests after load, through import, review, release and verify.
8. A Kiro IDE property-based test passes: export, parse and re-export of the canonical files gives identical bytes (K3).

**Fallbacks:**
- Zip library fails: individual file downloads.
- Autosave fails: case file only (D7 still holds).

### LC-06 Product polish, proof page and Kiro write-up

**Kiro spec:** `lc-06-polish`.

**Outputs:**
- UI polish and mobile tabs;
- `src/ui/proof/`, which reads test results generated at build time;
- `docs/proof/accessibility.md`;
- curated `docs/proof/kiro.md`.

**Pass/fail checks**

1. Every polish criterion in DESIGN.md is met and recorded.
2. The proof page shows, with date and build:
   - fixture pass counts;
   - offsetting-error detection by comparison level;
   - stale binding;
   - egress;
   - replay results.
3. `kiro.md` satisfies K6, including the counterexamples Kiro's property-based tests found. It lists MCP, custom agents or powers only if they were actually used.
4. The slow-read and cancel path is demonstrable.

**Fallback:** mobile may ship as a read-only review if time runs short. Mobile is a DESIGN item, not a requirement.

### LC-07 Baseline, launch and submission

**Outputs:**
- `docs/proof/results.md`;
- final README;
- `docs/submission.md` (Devpost text and the Kiro write-up);
- the video.

**Pass/fail checks**

1. The baseline protocol in PRODUCT.md is run, with participants or by the builder with the bias disclosed. `results.md` reports counts and context only.
2. With the user's go-ahead, deploy the static build, then run the Cedar Street journey and the egress test against the live URL from a clean browser profile.
3. With the user's go-ahead, publish the public GitHub repository: license detected in the About panel, `.kiro/` at the root and not ignored, run instructions in the README.
4. The video is under 3:00, public on YouTube, shows the app working, and uses no third-party music or trademarks without permission.
5. The Devpost entry is filed in Resurrection, with the description, the Kiro write-up and all links, and submitted by Dec 4 20:00 PKT. The rules are re-verified on submission day.
6. The AGY pre-submission consultation is recorded.
7. The judge build stays available until Jan 30 2027 02:00 PKT.

## Fixture coverage

FIXTURES.md owns the expected results. This table shows which task's checks exercise each fixture.

| Fixture | LC-02 | LC-03 | LC-04 | LC-05 |
|---|---|---|---|---|
| Golden A and B | Yes | Yes | Yes | Yes |
| N1, N2a, N2b, N2c, N4a, N4c, N8a, N8b | Yes | | | |
| N3, N4b, N5 | Yes | | Yes | |
| N6, N7 | Yes | Yes | Yes | |
| V1, V4 | | Yes | Yes | Yes |
| V2-O1 to V2-O4 | | V2-O2 | Yes | |
| V3, V5, V6a, V6b | | | Yes | Yes |

Checks that do not depend on a fixture: worker race and cancel (LC-02); commit compare-and-set (LC-04); two tabs, tab kill, quota, CSV injection, egress and replay (LC-05); keyboard, zoom and print (LC-06).

## Demo video (2:40 target, under 3:00)

| Time | Content | Criterion |
|---|---|---|
| 0:00-0:15 | A record from the dead app as its users saw it: "The system is gone. Its last copy still knows who has the drill." | Theme check, Presentation |
| 0:15-0:40 | Drop the files; both profiles detected; coverage 24 of 24; code-page choice shown | Design, Impact |
| 0:40-1:05 | 16 against 18; alias and duplicate traced to source bytes and report lines; decide | Design, Innovation |
| 1:05-1:25 | **18 = 18. Not done.** L-1020 held; why the old report missed it; print the shelf sheet | Innovation, Impact |
| 1:25-1:45 | Release with label and digests; change one byte to show a stale decision; verify by replay | Technological, Design |
| 1:45-2:20 | Kiro: EARS spec, a property-based counterexample shrunk and fixed, the answer-key guard hook firing, steering | Technological Implementation |
| 2:20-2:40 | Measured fixture results on the proof page; who it is for; open source; works offline | Impact, Presentation |

## Submission checklist

- [ ] Rules re-read on submission day; deadline Dec 4 2:00 pm PT (Dec 5 03:00 PKT)
- [ ] Functional URL tested from a clean profile
- [ ] Public GitHub repository, license visible in About, `.kiro/` at root and tracked
- [ ] Video public on YouTube, under 3:00
- [ ] Description and Kiro write-up in English
- [ ] Category: Resurrection; bonus entries only if separately authorized
- [ ] Pre-existing dependencies and AI-assisted planning disclosed
- [ ] Judge build kept live until Jan 30 2027 02:00 PKT

## Requirement coverage

| Requirement | Owning tasks |
|---|---|
| LC-R01 | LC-02 (detection and pairing), LC-03 (intake screen) |
| LC-R02, LC-R04 | LC-01, LC-02 |
| LC-R03, LC-R05 | LC-03 |
| LC-R06, LC-R07 | LC-04 |
| LC-R08, LC-R09 | LC-05 |
| LC-R10 | LC-01, LC-03 (demo mode), LC-06, LC-07 |
| LC-R11 | LC-04 (sample rule, evidence entry), LC-05 (printable sheet) |
