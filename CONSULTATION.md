# AGY consultations and dispositions

AGY output is advisory. This document records what was adopted, refined or rejected, and why. Official contest and platform requirements are sourced independently and dated in [README.md](README.md), [PRODUCT.md](PRODUCT.md) and [ARCHITECTURE.md](ARCHITECTURE.md).

## 2026-11-25: independent planning review

**Run.** Claude Code reviewed the plan as hackathon judge, tool-library operator and migration systems reviewer, recording its own hypotheses before consulting AGY. The fresh AGY CLI consultation (v1.5.17) used a sanitized, synthetic 780-word brief, piped to `agy --disable-slash-commands --output-format json --print-timeout 240s` from an empty scratch directory. Result: conversation `cc412a9d-8bc9-4699-8ee0-330bfd73cfc1`, status SUCCESS, 143.7 s, 1 turn, no files written. Raw text: [brief](references/agy/2026-11-25-brief.md), [response](references/agy/2026-11-25-response.md). The user approved applying the review on the same day.

**Review findings applied**

| Finding | Change | Where |
|---|---|---|
| Kiro access and hackathon credits unproven; credit form closes Dec 1 12:00 PT | Human actions before agents start; Kiro floor K1-K6 | HANDOFF.md, IMPLEMENTATION-PLAN.md |
| Schedule had expired (LC-01 planned Nov 21-24) | Re-baselined M0-M6 with demo checkpoint DC1 | IMPLEMENTATION-PLAN.md |
| Kiro specs and steering scheduled last | Kiro spec before each task's code, from LC-01 | IMPLEMENTATION-PLAN.md |
| Count-only comparison hides offsetting row errors | Row-keyed comparison, row corroboration, offsetting suite V2-O1 to V2-O4 | DATA-FLOW.md, FIXTURES.md |
| Legacy report described as independent | Independence classes; system-independent evidence; LC-R11 verification sheet | PRODUCT.md, DATA-FLOW.md |
| One as-of date served both comparison and cutover | controlDate and cutoverDate with a visible roll-forward | DATA-FLOW.md, WORKFLOWS.md, FIXTURES.md V3 |
| Issue identity included the whole basis | Stable issueKey plus scoped dependencyDigest; carried, stale and retired decisions | DATA-FLOW.md |
| Bundle did not bind decisions or basis | `basis.json`, `decisions.jsonl`, manifest digests, integrity and replay checks | DATA-FLOW.md |
| Deleted rows excluded by default | Held until an explicit decision or recorded policy | DATA-FLOW.md, FIXTURES.md |
| Visual FoxPro null could read as blank | Null-flag decoding or a null-unsupported state | ARCHITECTURE.md |
| A wrong but valid memo file cannot be detected from bytes | Pairing states and MEMO_PAIRING_UNVERIFIED | ARCHITECTURE.md, DATA-FLOW.md |
| Browsers lack CP437 and CP850 decoders | Bundled tables; explicit choice or "leave undecoded" | ARCHITECTURE.md |
| Microsoft's v=vs.90 page conflicts on version bytes; no official dBASE III spec | Two sources plus a fixture per capability | ARCHITECTURE.md, IMPLEMENTATION-PLAN.md LC-01 |
| PDF.js CVE-2024-4367 | Pin 4.2.67 or later with `isEvalSupported: false`, plus a CSP without `unsafe-eval` | ARCHITECTURE.md |
| Two persistence formats | The case file is the portable state; IndexedDB is autosave only | ARCHITECTURE.md |
| Release label names diverged | One derived label table | DATA-FLOW.md |
| Mapping preview showed only the first rows | One row per value class with evidence | DATA-FLOW.md, DESIGN.md |
| Register had no borrower reference | Opaque borrowerRef | PRODUCT.md, DATA-FLOW.md |
| Theme fit at Stage One | Opening framing in the video and product direction | PRODUCT.md, IMPLEMENTATION-PLAN.md |
| Missing deliverables (YouTube, license in About, Kiro write-up) | Submission checklist | IMPLEMENTATION-PLAN.md |

**AGY recommendations**

| Recommendation | Disposition | Reason |
|---|---|---|
| Row-level set plus attribute reconciliation; ID-only matching misses a duplicate swap | Adopted | Matches the review's own finding, and the arithmetic was checked |
| Invariant for ambiguous dates (day ≤ 12 with no disambiguator) | Refined | Applies only to character-typed date columns, because D fields are YYYYMMDD. Implemented as policy evidence plus POLICY_SENSITIVE rows (FIXTURES.md V2-O2). |
| The legacy report is not an independent control; use shelf checks and borrower confirmation | Adopted | Became the independence classes and LC-R11 |
| Stable `issue_key` plus scoped `dependency_digest` | Adopted, refined | Keyed on the business subject rather than the physical ordinal for entity rules, so packed or shifted rows do not orphan issues |
| Compare-and-set on basis at commit | Adopted | Closes the gap between opening an issue and committing a decision |
| `basis.json`, `decisions.jsonl` and reconciler version in the bundle | Adopted | Required by AGENTS.md |
| Print `sha256(manifest)` on the handoff, or sign it | Rejected as stated | Circular, because the manifest lists the handoff's hash; signing is out of scope. The handoff prints basis, decision-set and business digests, and the app shows the manifest hash. |
| RETIRED and REJECTED_STALE states | Adopted, refined | RETIRED is an issue state. REJECTED_STALE is a commit outcome, not a stored state: compare-and-set rejects the commit. |
| "Reconciled" requires row-level corroboration | Adopted | Derived labels |
| A clean-room Python writer for all fixtures | Refined | An independently developed writer (`dbf`) produces valid fixtures, avoiding common-mode misreadings; custom byte mutation is used only for negatives |
| dbfread oracle plus structural byte assertions; eight negative classes for both profiles | Adopted, refined | An undeclared code page defers decoding instead of halting; a missing memo quarantines memo fields instead of failing the file |
| Wrong but valid memo file needs a pairing warning | Adopted | Confirmed: FPT headers carry no table identity |
| Alternative: cut over clean rows, quarantine exceptions, rely on physical checks, make the report optional | Partly adopted | Adopted the evidence types, the verification sheet and its risk-based selection with a deterministic draw. Partial release already existed. Demoting the report was rejected: it is the available control, now labelled with its independence class. |

**Consistency review after the edits.** A fresh Claude Code subagent read every planning document, looking for contradictions that would make two implementing agents diverge. Fixes applied on 2026-11-25:

- dependencyDigest no longer includes the source file's sha256, so unchanged rows in a new file copy stay valid (V5 carries 5).
- Comparison issues never change a disposition, which prevents feedback loops.
- Issues retire whenever their condition no longer holds after any recomputation.
- Coverage identities, live catalogue, alias normalization, DATE_IMPLAUSIBLE, row overrides, pairing confirmation, independence fields and decision-outcome vocabulary are now defined.
- DEC-3 is split into DEC-3a and DEC-3b, and DEC-2 no longer cites memo text.
- V2-O2 is redesigned with a later cutover. With control and cutover on the same day, plausibility checks already catch a swapped date before the comparison does, so no offsetting error arises.
- V3 now states its stale decisions.
- Per-profile verification sheets and expected-file names are defined.
- Demo mode, the intake screen and evidence entry now have owning tasks.

Still needing live verification: Visual FoxPro `_NullFlags` bit order as written by `dbf` and read by dbfread, and the DateTime (T) layout (LC-01 D).

## 2026-11-21: initial consultation (historical)

AGY CLI was consulted through the locally installed Gemini Companion bridge with the AGY engine, task `task-mwpiiu0g-5c0253aba0`, status 0, about 2m34s, with no touched files reported. Raw text: [brief](references/agy/brief.md), [response](references/agy/review.md). The 2026-11-25 review re-verified the Kiro surfaces and the IDE-only property-based testing claim.

| AGY observation | Disposition |
|---|---|
| Decommissioning and reconciliation is stronger than conversion alone. | Accepted. The workflow answers what can be carried into a replacement system and what is held back. |
| Make the evidence landmark visible in a raw byte inspector. | Accepted as a disclosure panel; the default view reads like a workbench. A printable handoff is included. |
| A missing sidecar should not throw out valid scalar rows. | Accepted with dependency gating: a missing memo needed for a conclusion blocks only that conclusion. |
| Deleted rows need review; stamping and a cryptographic signed certificate. | Deletion stays separate from returns. A checksum manifest and operator attribution only; no signatures, authenticity guarantee or permission to retire the source. |
| Guessed file signatures, memo block lengths and deletion dates. | Discarded. Formats are verified against independent sources and fixtures, and no deletion timestamp is inferred. |
| A browser worker guarantees an air gap; CRDT ledger. | Discarded. The ordinary path has no upload by design and needs egress verification. Single-case revision control with explicit export and reopen. |
| Kiro IDE is mandatory. | Corrected. The official rules allow Kiro IDE, CLI, Web or Crew; property-based correctness testing is IDE-only (re-verified 2026-11-25). |

## 2026-11-25: LC-01 execution consultations

AGY CLI received three sanitized briefs, each in a fresh empty scratch directory. [Fixture review](references/agy/2026-11-25-lc01-fixture-review.md), [oracle review](references/agy/2026-11-25-lc01-oracle-review.md), [corpus readiness review](references/agy/2026-11-25-lc01-corpus-readiness.md). Their status was SUCCESS.

| Finding | Disposition |
|---|---|
| Equal counts can conceal control versus cutover membership changes. | Adopted exact memberships and movement expectations in the variant ledger. Resolve cohort wording before LC-04. |
| dbfread payloads alone cannot prove null semantics or physical coverage. | Adopted typed and raw checks, including a populated date payload under an asserted null flag. |
| Wrong-but-valid and unterminated memos need controlled pointer/bounds checks. | Adopted. Structure tests verify unchanged pointers with different text in N4b, and an isolated, fully allocated final block in N4c. |
| Draft can go to the user for corpus review; Kiro, parser, and capability evidence remain open. | Accepted as advisory. The formal LC-01 gate is still open. |

## 2026-11-26: LC-03 implementation and review

AGY CLI drafted the [control report parser](references/agy/2026-11-26-lc03-report-proposals.md) and reviewed the [setup source](references/agy/2026-11-26-lc03-setup-review.md). Adopted demo-seed cancellation, trimmed scope comparison and lifecycle fixes. Actual scope mismatch and the source-only path remain distinct. The demo and local case keep separate registries.

## 2026-11-27: LC-04 contract freeze

The [AGY CLI contract freeze](references/agy/2026-11-27-lc04-contract-freeze.md) was recorded before implementation. Accepted distinct issue identity and decision dependencies, control versus cutover membership, explicit evidence-backed closure without a fabricated date, and labels driven by unresolved states. Adopted decision-head compare-and-set in addition to the basis check. The fixture answer key remains authoritative.

### LC-04 comparator and implementation review

AGY CLI supplied the row-matching draft after the contract freeze. Codex integrated indexed one-to-one matching with a distinct pending state and source-only scope handling. AGY reviewed the LC-04 domain after the first successful Cedar Street browser run. Codex tightened report-evidence requirements, preserved comparable printed control membership across administrative closure, and added tests. [Comparator draft](references/agy/2026-11-27-lc04-comparator.md) · [Implementation review](references/agy/2026-11-27-lc04-implementation-review.md)

## 2026-11-27 · LC-05 persistence and verification

AGY CLI advised on atomic IndexedDB revisions, browser locks, portable source reattachment, and independent integrity and replay. AGY then reviewed the integrated storage and verification code. Codex implemented the accepted changes and confirmed the production behavior in Chromium and Firefox. [Contract consultation](references/agy/2026-11-27-lc05-design.md) · [Implementation review](references/agy/2026-11-27-lc05-implementation-review.md)

## 2026-11-27 · LC-06 and local LC-07

AGY reviewed the polish and access changes, then reviewed the publication prerequisites against the synthetic build evidence. Codex tested accessible focus, adapted the record/source panes at 200% zoom, verified the in-app sheet and compiled the proof into the measured build. The submission draft and recorded walkthrough cite the observed held loan and external prerequisites. [LC-06 review](references/agy/2026-11-27-lc06-review.md) · [LC-07 review](references/agy/2026-11-27-lc07-submission-review.md)


## 2026-11-27 · LC-07 screen-reader checks

AGY CLI reviewed a synthetic brief for the NVDA walkthrough and independent viewer test. Codex ran actual NVDA, repaired two missed announcements, and repeated the browser and evidence checks. The viewer trial awaits participants. [AGY review and disposition](references/agy/2026-11-27-lc07-nvda-review.md) · [Observed accessibility results](docs/proof/accessibility.md)


## 2026-11-27 · LC-07 local verification follow-up

AGY CLI proposed checks for native Firefox, altered-file retry and the participant protocol. Codex reproduced stale verification state, fixed it, and also removed the report template's hard-coded tool and member prefixes. The browser preflight confirmed the mirrored input and the original Visual FoxPro archive. [AGY notes](references/agy/2026-11-27-lc07-local-followup.md) · [Local verification](docs/proof/gates/lc-07-local.md)


## 2026-11-27 · LC-07 native browser retest

AGY CLI reviewed exact foreground ownership and Windows Firefox isolation. Codex added a foreground check for the exact Playwright Chromium process before starting NVDA and before every native keystroke. Codex checked both the Playwright bundle and Mozilla's stock Firefox through geckodriver. [AGY notes](references/agy/2026-11-27-lc07-browser-retest.md) · [Runtime record](docs/proof/gates/lc-07-native-browser.md)


## 2026-11-27 · LC-07 local closeout

AGY reviewed the evidence boundary for the Visual FoxPro cross-browser run. Codex verified that a one-byte FPT change was refused and that valid replays matched across Windows Chromium and WSL Firefox. [AGY notes](references/agy/2026-11-27-lc07-local-closeout.md)
