# Last Copy product plan

## Direction

In this entry, Resurrection means bringing a dead database back long enough to testify. A community tool library has retired the xBase-era desktop application that ran its lending desk. Its DBF archive and its last printed loans report are the only remaining records of who has which tool. Last Copy reads the archive in the browser, compares it with the report, and gives the volunteer custodian an opening balance for the new system that holds up row by row.

| Approach | What the custodian still has to do |
|---|---|
| Manual: open the DBF in a spreadsheet, filter empty return dates, tick rows against the printout | Notice deleted rows and memo notes, check scope and dates, and live with a matching total that says nothing about which rows match |
| Converter, such as [Tembrica DBF repair](https://tembrica.com/en/dbf-repair) or a dbfread export | Decide what the recovered cells mean for each loan |
| Emulating the old application | Make the migration decision the old software never made |
| **Last Copy** | Review the exceptions it raises with source bytes and report lines side by side, then hand off a register whose manifest binds every input and decision |

**18 = 18. Not done.** In the demo the report and the register both count 18 open loans. Last Copy still labels the release *Reviewed with holds* because one loan the old report could not see is unaccounted for, and it prints the shelf check that settles it. Earlier Kiroween winners such as [Faxi](https://kiroween-2025.devpost.com/project-gallery) served a specific audience through an old medium; Last Copy does that for a migration decision.

## Audience, job and outcome

- **Audience:** the volunteer custodian or coordinator of a small community tool library that is retiring a DBF-based lending application. Assumed scale: hundreds to a few thousand loans, DBF tables with memo files, one printed outstanding-loans report.
- **Job:** before switching systems, find out which tools are out, who has them, and why each answer holds.
- **Outcome:** a loan register at the cutover date. Every accepted loan cites its source row and its corroboration. Every doubtful loan is held with a reason and a next physical action. A manifest binds sources, review basis and decisions.

## Requirements

| ID | Feature | Observable result |
|---|---|---|
| LC-R01 | Read-only case intake | Identify each file's role, profile, version byte, record counts and memo companion with a pairing confidence. Unknown versions and ambiguous pairings are visible. |
| LC-R02 | Two legacy format profiles | Profile A: dBASE III PLUS DBF (0x03, or 0x83 with a DBT memo). Profile B: bounded Visual FoxPro DBF (0x30) with an FPT memo, with fallback B2 FoxPro 2.x (0xF5). `docs/proof/capabilities.md` records the supported and unsupported types, memo formats and code pages for each profile, each with two sources and a fixture. |
| LC-R03 | Source-aware field mapping | The operator confirms the item, loan, issue-date, return-date and borrower-reference fields, the code page per source, the date policy for character-typed dates, the blank and null conventions, the report scope, the control date and the cutover date. The preview samples one real row per value class and shows the evidence for each choice. A saved mapping is reused only when the schema fingerprint matches. |
| LC-R04 | Record preservation | Keep physical record identity, raw bytes, memo provenance and pairing state, the deletion flag, each field's value state as defined in DATA-FLOW.md, and parse coverage. Every physical row is accounted for exactly once, and unread bytes are counted. |
| LC-R05 | Control evidence | Attach the printed report as a PDF, scan or photo. Every value used from it is a confirmed ControlLine (keyed, or proposed by the text layer or optional OCR) with page and region. Record its scope, its control date and its independence class. |
| LC-R06 | Reconciliation and exception queue | Compare at the strongest level the evidence supports: row-keyed on loan ID, item and issue date, otherwise aggregate. Show per-row corroboration, the possible range of the total while rows are held, and a roll-forward when the control and cutover dates differ. Raise the issues listed in DATA-FLOW.md. |
| LC-R07 | Human resolutions | Accept, exclude or hold with cited evidence: source row, report line, shelf check, borrower confirmation or a recorded policy. A decision stays valid only while the evidence it relied on is unchanged; otherwise it becomes stale and visible. Deleted rows leave the held state only by decision. Revision history is kept. |
| LC-R08 | Migration outputs | Catalogue and loan register at the cutover date, exceptions, review CSV, printable handoff, verification sheet, `basis.json`, `decisions.jsonl` and a manifest that binds sources, basis, decisions and outputs. The release label is derived (DATA-FLOW.md). |
| LC-R09 | Repeatable cases | The case file carries the full review state. Reopen it or hand it to a second operator, reattach originals by hash, and verify a release by integrity (bundle alone) and by replay (bundle plus originals). Local autosave is optional crash recovery. |
| LC-R10 | Judge-ready proof | Original fixtures for both profiles with an answer key signed off before parser code, seeded negative and offsetting-error suites, an in-app proof page of measured fixture results, a manual baseline protocol, an accessible runnable demo, and Kiro build evidence from the first task. |
| LC-R11 | Physical verification sheet | A printable shelf-check list covering every held row, accepted rows in the risk categories defined in DATA-FLOW.md, and two accepted rows from a deterministic draw. Results entered back become system-independent evidence. |

The first build slice runs one known archive through every stage so the assumptions are tested together; it removes no requirement. Repairs outside the two profiles surface as unsupported. A restored value is claimed only when the source holds it.

## Demonstration fixture

Fictional Cedar Street Tool Library. The loan table has 24 physical rows and the legacy report, printed on the cutover date for the Main branch, lists 18 open loans and a total of 18. Before review Last Copy accepts 16. After the alias and duplicate decisions it accepts 18, matching the report. The orphan loan stays held: the old report never listed it, because the legacy application hid loans whose catalogue item was deletion-flagged. Planned result: 18 accepted open, 3 historical, 2 excluded, 1 held, labelled *Reviewed with holds*. [FIXTURES.md](FIXTURES.md) holds the row-level answer key, the variants and the negative fixtures. These are fixture targets, never measured outcomes.

## Control evidence and independence

A report printed by the retired application is independent of Last Copy's parser but not of the legacy data: the same tables, joins and filters produced it. It can confirm decoding and expose mapping errors. It cannot reveal a loan the old system itself lost. Every piece of evidence carries an independence class:

| Class | Examples | What it can establish |
|---|---|---|
| Source | DBF row, memo note | What the archive says |
| Parser-independent | Legacy report line or total | That decoding and mapping agree with what the old system printed |
| System-independent | Shelf check, borrower confirmation | Where the tool actually is |

A row-keyed report (one line per open loan) supports row conclusions. A total alone supports only an aggregate comparison and caps the release label. A report for another branch or period is incomparable, even when its total coincides.

## Success measures

All are measured on fixtures and always labelled synthetic.

| Measure | Target |
|---|---|
| Known-answer dispositions | 24 of 24 Cedar Street rows in both profiles |
| Physical-row accounting | The coverage identities in DATA-FLOW.md hold for every fixture, with no silent drops |
| Negative suite (FIXTURES.md N1 to N8) | Each class produces its specified diagnostics in each applicable profile |
| Offsetting errors (FIXTURES.md V2-O1 to V2-O4; the count stays 18) | Row-keyed comparison flags 100%; the proof page reports which comparison level catches each one |
| Stale binding | 100% of decisions whose cited evidence changed go stale; 0% of the others |
| Egress | 0 network requests after app load, from import to export (Playwright log) |
| Replay | Identical businessDigest across 2 runs in Chromium and Firefox |
| Citation coverage | 100% of accepted rows have a working locator; every Cedar Street accepted row links to a report line |

## Impact evidence

Measure the manual baseline against Last Copy on mirrored fixtures (same structure, different IDs) in counterbalanced order, with one to three participants who did not build the app. Record active minutes, rows classified correctly, whether the orphan was found, and wrongly carried loans. Without volunteers, the builder runs the protocol and discloses the bias. Novelty and usability remain hypotheses until pilot evidence exists. Savings or adoption are never reported from synthetic fixtures.

## Judging map

Verified against the [official rules](https://kiroween.devpost.com/rules) on 2026-11-25. Stage One is a pass/fail check that the project fits the theme and reasonably applies Kiro; insufficient Kiro use can disqualify. Stage Two weighs five criteria equally, and judges may score from the video and description alone.

| Criterion | Evidence Last Copy shows |
|---|---|
| Potential Impact | A real custodian decision, the held loan and its shelf check, measured fixture results, the baseline protocol |
| Technological Implementation | Kiro specs before code, steering, hooks, IDE property-based tests with the defects they found, and an honest tool split in `docs/proof/kiro.md` |
| Design | One-glance hero comparison, source-to-decision flow, keyboard and print paths |
| Innovation/Idea | Reconciliation that refuses a coincidental total, closed by system-independent evidence |
| Presentation | A 2:40 video running from dead record to held loan to verified handoff |
