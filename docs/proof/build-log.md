# Build log

## 2026-11-25 · LC-01 corpus fallback

**Tools:** Codex desktop shell and AGY CLI. **Spec:** `lc-01-corpus` pending actual Kiro access. The user authorized local execution and deferred Git initialization. LC-01 B–E proceeded under the documented Kiro-unavailable fallback. Kiro authorship, spec-before-code ordering and Git commit ordering remain unverified. No application parser exists.

**Codex changes:** drafted the Cedar Street and ten variant ledgers, authored the adapter and negative expectations from the plan and byte arithmetic, wrote fixture and independent verification tools, generated the binary corpus and control reports, and ran a dependency spike. Catalogue descriptions and categories absent from FIXTURES.md were filled with original fictional values. The writer normalizes fixed header dates and the intended code-page flag, and enables the Visual FoxPro memo table flag when producing an FPT companion. Empty memos use an empty pointer. N7 keeps populated date bytes under a set null bit to make flag precedence testable.

**AGY CLI:** three sanitized consultations in empty scratch directories. Fixture review identified the control/cutover membership and null-oracle risks. Focused memo review confirmed the one-field DBT mutation and wrong-but-valid pairing checks. Readiness review deemed the candidate ready for human corpus review, with the Kiro, app parser and two-date contract limits below. Raw briefs and responses are in `references/agy/2026-11-25-lc01-*.md`. AGY did not open project files or write code in this session.

| Check | Result |
|---|---|
| Ledger | Passed 24 loan rows, 32 catalogue rows, 18 report lines, two possible ranges, ten variants and exact V2-O2 memberships. |
| Independent reader | Passed 7 golden and changed DBF inputs, checking active and deleted rows, typed values and memo text. Raw verification separately checked nullable fields. |
| Structure | Passed all golden fields, 26 negative inputs, and V5's exact DATEOUT-only changes for both profiles. |
| Clean rebuild | Reproduced all 70 generated files byte-for-byte. |
| Answer key | 69 files in `fixtures/ANSWER-KEY.sha256`. Draft inventory sha256 `7581a3a4bfcd4392d61fec951aecfeedd2ceb8d84ca5e4022cbf255ca6352f2d`. Awaiting user sign-off. |
| Report | Poppler and PDF.js 6.5.438 both extracted the main report. The PDF.js spike checked the exact 18 lines, branch/date, total and absence of document JavaScript. |
| DBF candidate | loaders.gl 4.5.5 returned zero rows for both golden loan DBFs on the Node-hosted API spike. It cannot satisfy the raw-lineage and sidecar contracts. |
| Open | Kiro access, authoring and hook execution. Full capability source matrix, production adapter comparison and browser wiring. LC-02 remains gated. |

Commands from the project root after installing `tools/fixtures/requirements.txt` into `.venv`:

```powershell
& .\.venv\Scripts\python.exe tools/fixtures/run.py verify
& .\.venv\Scripts\python.exe tools/fixtures/run.py reproduce
```

## 2026-11-26 · LC-01 answer-key approval

The user selected “Approve this answer key” for the 69-file inventory. Verified SHA-256: `7581a3a4bfcd4392d61fec951aecfeedd2ceb8d84ca5e4022cbf255ca6352f2d`. This approval was recorded before any application parser files existed. The inventory itself is unchanged. Kiro and Git are deferred by the user.

## 2026-11-26 · LC-02 intake and LC-03 mapping foundations

Codex implemented the bounded header and field adapters, evidence locators and worker host. AGY CLI generated the initial DBT/FPT memo reader and ran separate reviews of the worker contract and exact source. Codex corrected FPT payload offsets, actual versus expected companion kind, and high-bit memo pointer diagnostics. The AGY results are recorded under references/agy. The source code and test commands ran without Git or Kiro per the user's decision.

The 30 golden and negative adapter checks, 300 seeded coverage cases, worker tests, OEM reference and decoding vectors passed. The actual Chrome worker cancelled after the first 1 MiB slice and retried successfully on both profiles with the approved input hashes. Firefox exited at browser startup. The narrower 100,000-row benchmark and 350,000 field cap are documented in performance.md.

Codex started LC-03 with schema-bound mapping, explicit return conventions, code-page handling and the date-policy comparison. V2-O2 selects R16 and R22 as membership-sensitive despite zero invalid dates under either policy. Report intake and mapping UI remain open.

## 2026-11-26 · LC-03 report intake and mapping UI

Codex implemented the React/Vite source, mapping and report screens, browser-local PDF/scan reading, source-located keyed and proposed evidence, schema-bound mapping reuse and immutable preparation input. AGY CLI drafted the printed template parser and reviewed the exact setup sources. The reviewed findings and dispositions are under references/agy. Kiro and Git stayed deferred.

Typecheck and all 65 tests passed. Production build passed with a Vite size notice for the lazy PDF.js chunk. Chrome prepared the Cedar Street PDF case with 19 confirmed values, preserved ANNEX as a mismatch, keyed and confirmed a total on a rasterized Cedar Street scan, and preserved a separate local catalogue selection after demo reset. Chrome produced no console errors in the final journey and no horizontal overflow at 390 px. See gates/lc-03.md.

## 2026-11-27 · LC-04 reconciliation and review

**Tools:** Codex desktop, AGY CLI, Playwright with Chrome. **Task:** LC-04, planned spec lc-04-reconcile. The Kiro spec and IDE property run are deferred under the user's current instruction.

AGY completed the contract freeze before LC-04 application code, supplied a pure comparator draft, and independently reviewed the implemented domain. The three conversations and review dispositions are recorded in references/agy. Codex implemented the control-date and cutover registers, immutable decision events with scoped dependency fingerprints, review actions, evidence entry, and deterministic sampling. The review UI shows both counts, matched lines, held rows, source bytes, the decision preview, and stale evidence changes.

Cedar Street reached 16 → 17 → 18 accepted in Chrome. All 18 printed rows matched. L-1020 and T-099 retained explicit holds with a shelf-check next action. The UI also exercised the V6 evidence outcomes. Vitest passed all 83 tests, including 18 LC-04 cases and 48 seeded dependency checks within the property test. Typecheck and production build passed. The independent fixture verification matched the 69 approved hashes and reproduced all 70 generated inputs byte-for-byte. See [the gate and screenshot](gates/lc-04.md).

## 2026-11-27 · LC-05 persistence, release and verification

**Tools:** Codex desktop, AGY CLI, Playwright Chromium on Windows and Firefox on Ubuntu/WSL. **Planned spec:** lc-05-release. Kiro and Git stayed deferred.

AGY reviewed the persistence contract and later audited the implementation. Codex addressed lock release on conflicts, serialized deletion, storage-head isolation, portable case lineage and unique evidence-backed report explanations. Code is in src/persistence, src/export, src/verify and the release and verify UI. Exact dependencies fflate 0.8.3 and Playwright 1.65.1 are pinned. The build fingerprint binds local source, dependency-lock and bundled fixture bytes.

Typecheck, 91 tests and Vite build passed. Chromium 159 closed a tab with a pending IndexedDB write, recovered the last complete revision, and exercised read-only contention and quota fallback. The generated print artifacts passed A4 and Letter page checks. Chromium and Firefox each saved or reopened the Cedar Street case, verified the matching release and reproduced the business digest twice with L-1020 held. Both engines recorded zero post-load HTTP and WebSocket requests in the app journey. Approved fixtures were unchanged. See the [LC-05 gate](gates/lc-05.md).

## 2026-11-27 · LC-06 UI and proof

**Tools** Codex, AGY CLI, Chromium and Firefox via Playwright, and axe-core 4.14.0. Codex implemented responsive review panes, keyboard focus and decision actions, a held-loan summary with print preview, synthetic paced intake, and a build-matched proof page. AGY reviewed focus, responsive navigation, print and proof. Automated accessibility, actual 200% zoom, keyboard review through replay and slow-read cancel/retry passed. Fixture and browser evidence is in measured.json. Independent viewer timings and manual assistive-technology checks are still open. The Kiro evidence is deferred. [LC-06 evidence](gates/lc-06.md)

## 2026-11-27 · LC-07 local materials

Measured a builder-assisted baseline using Excel 16.0 and the same-shape mirrored Profile A inputs. Excel exposed 23 physical loans and 30 catalogue rows. Last Copy accounted for all 24 loans and 32 catalogue rows. Both reviews held the orphan. Recorded and decoded an 83.48-second local demo and wrote English captions. Drafted the project overview and recorded AGY's consultation. The user reported that Git was initialized and requested no commits. Publication was pending authorization and Kiro evidence. [Baseline](results.md) · [Project overview](../submission.md)

## 2026-11-27 · LC-07 screen-reader and launch handoff

Codex ran NVDA 2026.3.1 with headed Chromium 159, reviewed its emitted speech and corrected missed decision and replay announcements. The final run passed all 11 speech checkpoints and replay still held L-1020. Typecheck, 91 unit tests, both browser replay runs and the populated proof-page axe check passed on the updated build. AGY CLI reviewed the walkthrough and viewer protocol. The three independent viewer observations and external launch remain pending. [Accessibility results](accessibility.md) · [Viewer test](viewer-test.md) · [Launch checklist](../launch-checklist.md)

## 2026-11-27 · LC-07 local verification follow-up

Codex changed the release verifier, original-file picker and printed report proposals. Two focused regressions failed before the fixes. The release journey now verifies changed expectation, bundle and original rejection followed by exact retry and byte-identical case reopening. The mirrored report and original Visual FoxPro archive passed normal Chromium file intake. WSL Firefox passed both profiles' worker cancel/retry and release replay with L-1020 held. Native Windows Firefox still exited before navigation. Typecheck, 92 Vitest tests, fixture reproduction, Chromium keyboard and axe checks, and the build-bound proof page passed. The previous NVDA run remains the speech receipt. AGY CLI reviewed the local scope and independent participant protocol. [Local gate](gates/lc-07-local.md)

## 2026-11-27 · LC-07 NVDA and native Firefox retry

Codex updated `tests/e2e/screen-reader.mjs` and `tests/e2e/nvda-keys.ps1` to wait for the exact test window before startup and guard all native input. Six NVDA checkpoints passed on the latest preview before foreground focus was lost. The final focus wait expired. The full 11-checkpoint result stays bound to the previous build. Windows Playwright Firefox and verified stock Firefox 161.0 via geckodriver 0.37.1 exited before navigation. AGY CLI reviewed the focus handoff and Firefox isolation. Production source and the build fingerprint stayed the same. [Runtime record](gates/lc-07-native-browser.md)

## 2026-11-27 · LC-07 local closeout

Codex extended `tests/e2e/local-cases.mjs` to exercise the full Visual FoxPro release flow in Windows Chromium and WSL Firefox. Both reopened the same portable case byte for byte, rejected one altered FPT, replayed twice with 18 accepted and L-1020 held, and matched the business digest with zero post-load requests. Codex refreshed the `tests/e2e/demo-video.mjs` recording and verified all 2,089 frames, 83.56 seconds of video and 11 English captions. Typecheck, 92 Vitest tests, the 69-file answer key and reproduction of 70 inputs passed. AGY CLI reviewed the claims from the browser test. The NVDA focus wait timed out before startup and headed Windows Firefox exited before navigation. [Local closeout](gates/lc-07-closeout.md)

## 2026-11-29 · Repository organization and ignore rules

**Tool:** Copilot SDK in VS Code, PowerShell. **Task:** Repository hygiene; no milestone spec. Added the root `.gitignore` for local dependencies, build output, Python caches, browser artifacts, test output and local environment files. Added a concise repository map to the README. Existing paths already follow the project's source, test, fixture, tool and evidence boundaries, so no files were moved. Historical tracked outputs and the existing working-tree changes were left untouched; no files were staged or committed. TypeScript typecheck passed, and ignore-rule checks confirmed generated paths are ignored, `.env.example` is allowed, and `.kiro/` is not ignored.

## 2026-11-29 · GitHub push-size cleanup

**Tool:** Copilot SDK in VS Code, PowerShell and Git. **Task:** Local push preparation; no milestone spec. Rewrote local `main` in an isolated copy to remove `.venv/`, `node_modules/`, `dist/`, `.playwright-cli/` and `test-results/` from its commit history; the root `.gitignore` excludes these generated paths going forward. The original history contained seven blobs of at least 50 MiB, including Firefox and NVDA binaries. The rewritten `main` has zero reachable blobs at that threshold, contains no generated-output paths, and retains the application, package manifest and proof documents. Local generated directories and unrelated worktree edits were preserved; the previously requested `xul.dll` remains absent. No push was performed.

## 2026-12-01 · LC-07 reviewed entry and Kiro handoff

Codex added a build-bound synthetic case in the proof writer and reused the portable-case UI for the reviewed entry. The shortcut allocates a fresh working case, verifies the source hashes and recomputes the same review. The first run exposed a late bundled font request. After preload, Windows Chromium and WSL Firefox passed the shortcut, exact digest replay, 390px axe audit, case isolation and zero post-load network checks. Typecheck, 92 tests, both profile release journeys, 12 Chromium accessibility scans and corpus verification and reproduction passed. The refreshed local demo begins on the 18 matched and one held outcome and decoded to 85.96 seconds. AGY CLI reviewed the scope and runtime checks. The Kiro replay-receipt spec task is staged as a brief and awaits sign-in. [Reviewed entry evidence](gates/lc-07-reviewed-demo.md) · [Kiro brief](../kiro-next-task.md)

## 2026-12-01 · LC-07 judge review and stale-review fixes

Codex reproduced the stale wrong-tool instruction, carried acceptance defaults in a changed duplicate group, and hidden unresolved print action. It fixed those in the review summary and decision form, exposed the stale demo fallback, and added four focused runtime checks. Those checks passed in Windows Chromium and WSL Firefox. The measured release, both profiles, 92 tests, approved fixtures, keyboard/axe checks and reviewed entry passed. AGY CLI reviewed the rubric and the V2-O4 demonstration. The recut decoded to 92.16 seconds and all 12 caption midpoints were visibly present. The first Kiro implementation remains staged and unexecuted. [Judge review](../judge-review.md) · [Verification](gates/lc-07-judge-review.md)

## 2026-12-01 · LC-07 replay receipt

Native Windows Kiro CLI 3.8.0 authored the three requirements-first spec files before editing code. A second CLI session wrote the receipt builder, replay integration, Verify controls and domain tests. AGY CLI reviewed the contract and the implementation. Codex tightened the UI disclosure, added the shelf-evidence closure tests and browser lifecycle checks, and refreshed the measured Proof page, reviewed demo, and submission draft.

Build and typecheck passed. Vitest passed 101 tests. Windows Chromium and WSL Firefox each downloaded matching JSON twice for both Cedar Street memo profiles, with 18 accepted, L-1020 held and zero post-load requests. Changed receipt inputs were rejected until corrected. The reviewed deep link, keyboard download and 12 axe scans passed. The approved 69-file answer key verified and 70 binary inputs reproduced. [Spec](../../.kiro/specs/replay-receipt/tasks.md) · [Kiro evidence](kiro.md) · [Verification and demo](gates/lc-07-replay-receipt.md)

## 2026-12-01 · LC-07 NVDA on the replay receipt build

Codex extended the Windows NVDA runner in `tests/e2e/screen-reader.mjs` and reused the receipt assertion in `tests/e2e/release.mjs` for the native download. Kiro CLI and AGY CLI reviewed the synthetic test protocol. NVDA 2026.3.1 and headed Chromium 159.0.8154.6 passed all 12 measured speech checkpoints on build `ff8529180904ef1949966edae6882338a13a84a19dbe70b04a45ee8cefbcda68`. Tab reached the receipt button and NVDA read its sharing disclosure. Native Enter downloaded JSON that matched the verified release and retained L-1020 and its shelf check. The run required no foreground handoff and recorded zero browser errors and zero post-load requests. The production app was tested as built. [Accessibility evidence](accessibility.md) · [Viewer protocol](viewer-test.md)

## 2026-12-02 · LC-07 viewer test setup

Codex added the offline facilitator screen for the existing protocol. A synthetic Chromium smoke run exercised all three slots, two early stops, the ten-second cutoff, focus restoration and the anonymous JSON download. It recorded zero network requests. The independent trial has zero collected participant responses and still needs three first-time viewers. [Viewer protocol](viewer-test.md) · [Local facilitator screen](../../tools/proof/viewer-session.html)

## 2026-12-02 · LC-07 judge kit and clean static build

Kiro CLI wrote the `.kiro/specs/judge-evidence` spec and initial `tools/proof/check-judge-evidence.mjs`. Codex tightened the physical-row and case checks, added exact-byte Git attributes for fingerprint inputs and fixtures, and built and verified the two local ZIPs. AGY CLI reviewed the plan and the implemented checker. The README, judging guide and submission draft now link the clean-build evidence and explain how to replay the packaged synthetic case.

All 98 fingerprint inputs passed the three Git filter settings. A clean `npm ci` and production build reproduced all 11 assets byte for byte. Fresh local Chromium and WSL Firefox contexts passed the judge path with zero post-load requests. Manual file attachment and byte-identical kit replay were exercised in Chromium. The checker passed the extracted kit and rejected seven altered copies. Typecheck, 101 tests and the approved 69-file answer key passed. The browser build and its measured NVDA evidence share the same fingerprint. The viewer trial remains deferred. [Spec](../../.kiro/specs/judge-evidence/tasks.md) · [Gate](gates/lc-07-judge-kit.md)

## 2026-12-02 · LC-07 Claude review and hardening

Codex, AGY CLI and Kiro CLI read the local review. Kiro CLI authored `.kiro/steering`, `.kiro/hooks` and the `release-hardening` spec. It wrote generated and example tests, then implemented C1, C2, C3 and C10 in the release, domain, persistence and mapping modules. Codex independently recorded eight red regressions, then 120 passing tests after the source changes. The December 2 local outputs recorded 69 fixture files verified and 69 focused tests passing. The observed Kiro session and hook events are recorded separately on December 3. AGY reviewed the actual source and the narration draft.

Codex added the report-omission explanation and a file-free verification entry, corrected the historical Kiro plan and evidence claims, and rewrote the judge path. A clean isolated build remeasured both memo profiles in Chromium and WSL Firefox, then passed the bundled judge replay, 12 axe scans and all 12 NVDA speech checkpoints. The two final local ZIPs passed extraction and verification. The 113-second widescreen capture decoded with 14 visible caption bands. The prior proof and recording were retained. Narration, commits, hosting and publication are pending. [Spec](../../.kiro/specs/release-hardening/tasks.md) · [Measured gate](gates/lc-07-review-hardening.md)

## 2026-12-02 · Archive intake and portable case reliability

Kiro CLI authored the legacy intake spec, implemented rotated PDF rows and memo limit handling, and wrote tests. Codex hardened the browser autosave lineage check and added an explicit separate-case import option. AGY reviewed the changes. The isolated production run passed 132 unit tests, Cedar Street replay in both profiles and browsers, and the divergent case recovery scenario. The updated Proof page is bound to that build. [Spec](../../.kiro/specs/legacy-intake/tasks.md) · [Verification](gates/lc-07-product-reliability.md)

## 2026-12-02 · Report replacement and operator handoff

Kiro CLI read the Claude review and wrote the archive-boundary-followup spec. The headless task dispatcher could not start the spec tasks. A separate Kiro CLI turn implemented the DBF terminator and EOF diagnostics, numeric handling, and executable capability tests through scoped file tools. Codex implemented archive-wide size validation, conservative typed report replacement, policy and override guards, and the shelf-sheet and handoff changes. AGY reviewed the contracts and checked the implemented report and sheet paths.

Codex observed two focused failures on the preceding source, then passed typecheck, 182 tests, the 69-file answer-key check and reproduction of 70 binary inputs. Chromium and WSL Firefox passed both profile journeys and the equivalent report replacement, with L-1020 held. A4 and Letter prints, 12 axe scans, keyboard and 200% reflow passed. The current NVDA attempt stopped at the foreground guard. The workspace build matched the tested static build byte for byte. [Spec](../../.kiro/specs/archive-boundary-followup/tasks.md) · [Verification](gates/lc-07-product-followup.md)

## 2026-12-03 · Claude follow-up batch

Codex added three focused decision and standalone-integrity regressions against the preceding build and observed all three fail for the expected behavior. It shared decision validation across authoring and replay, bound records to the journal, hardened manifest and print validation, fixed memo replay and legacy return conventions, and made receipt generation verify the typed digest. Antigravity CLI implemented PDF text orientation, EOF and code-page diagnostics, keyboard focus, and capability tests and then independently reviewed the core verification. Antigravity also corrected historical NVDA claims, build links, and tool disclosures.

A read-only Kiro CLI session emitted two genuine SessionStart operation events. Codex matched those operation events to the saved inventory result and 90 passing focused domain tests. The shareable record retains the event IDs and results and omits local paths and environment values. [Hook evidence](kiro-hooks/2026-12-03-session-start.json)

The first production recheck caught a focus regression for the bundled case. The follow-up preserved its original heading focus while retaining the new focus transitions for reopened user cases. Codex ran a second clean isolated build with 207 tests, typecheck, fixture verification and reproduction, both browser engines and memo profiles, A4 and Letter print, 12 axe scans, 200% reflow, and the exact reviewed bundle. The portable NVDA runtime's update dialog interrupted the first attempt. The isolated test profile completed all 14 checkpoints and the native receipt download with the same final build. Both local ZIPs matched their extracted contents, and the checker accepted the evidence kit and rejected the duplicate-entry regression. [Measured gate](gates/lc-07-dec3-review.md) · [NVDA evidence](nvda-2026-12-03.json)

## 2026-12-04 · N18 saved-case revision history

Codex implemented the persistence changes in `src/persistence/case-file.ts`, `src/persistence/autosave.ts`, `src/ui/release/use-autosave.ts` and `src/ui/review/review-board.tsx` against the case-file and recovery contracts. AGY CLI ran a design consultation followed by a read-only review of the patch. The previous build reproduced the portable continuation opening read-only. The new build passed the added legacy-format, multi-edit continuation, divergent-branch, concurrent-tab and IndexedDB transaction regressions. The local build preserves downloadable reviews through an autosave conflict and lists valid saves alongside malformed metadata. The exact-source replay, acceptance and hold checks passed in Windows Chromium and WSL Firefox. Typecheck, 209 tests, fixture verification and fixture reproduction passed. The workspace build and isolated build matched on 11 files. The native NVDA check stopped at the foreground guard. [Measured gate](gates/lc-07-dec4-case-lineage.md) · [AGY disposition](../../CONSULTATION.md)

## 2026-12-04 · DBF numeric and PDF text intake

Codex reproduced the C14b decimal spelling mismatch and a call stack error from a synthetic report line with 150,000 text fragments. It unified the decimal conversion paths in `src/formats/scalars.ts` and accumulated report row bounds in the existing run traversal in `src/evidence/pdf-text.ts`. AGY CLI reviewed outstanding findings and the implemented fixes. The capability and PDF tests passed, along with typecheck and 211 tests. The approved fixture inventory and binary reproduction matched. Windows Chromium and WSL Firefox completed the Cedar Street save, reopen and replay journeys for both profiles. L-1020 remained held. Chromium passed five focus transitions, 200% reflow and 12 axe scans. The isolated and workspace builds matched byte for byte. The native NVDA attempt timed out waiting for the test window to receive Windows foreground focus. [Measured gate](gates/lc-07-dec4-intake-review.md) · [AGY disposition](../../CONSULTATION.md)

## 2026-12-04 · Third review and local submission checkpoint

Codex copied 415 files for the measured build before editing, then installed dependencies in the checkpoint, ran typecheck and all 211 tests, and reproduced the 11 production assets. All 104 fingerprint inputs match that checkpoint and retain their bytes with the three Git autocrlf settings. AGY CLI reviewed the reporting and proof issues against the working tree. Codex corrected the Kiro spec names, task-dispatch status, property attribution and December 3 hook record. The accessibility write-up identifies the complete December 3 run and the focus-blocked December 4 run.

The current-proof checker rejects a duplicate link to an older build and false NVDA claims in either word order. The offline kit checker reuses the app's ZIP reader and writer and rejected the deflated and commented review samples. Codex extracted and verified the current local DBT evidence and static-site ZIPs in `test-results/lc-07/dec4-review3/packages/`. The kit reports 18 accepted and L-1020 held for Shelf check T-099. The source fingerprint and recorded browser evidence match the unchanged checkpoint. [Measured build](gates/lc-07-dec4-intake-review.md) · [Kiro evidence](kiro.md)

## 2026-12-04 · Operator recovery and release verification

Kiro CLI implemented R9 and R10 in `src/domain/review-base.ts` and `review-rules.ts` and authored the focused tests. The spec files followed the initial draft in that session, as the spec notes. Codex independently observed three failures on the checkpoint and passed all 26 focused tests under the new behavior. Codex implemented the setup and save focus changes, memo availability, override recovery and decision validation, PDF stream cleanup, and release integrity checks. AGY CLI reviewed the domain and verifier changes.

Codex verified typecheck, 230 unit tests, all 69 approved fixture files and reproduction of 70 inputs. The verifier retained all 21 previously accepted ZIPs in the recorded sweep. Windows Chromium and WSL Firefox passed both memo profiles and all six setup and save focus checks. Chromium passed five Verify and Open transitions, 200% reflow and 12 axe scans. The operator-recovery NVDA run passed all 14 checkpoints after a partial foreground-loss attempt. The native receipt retained L-1020 and its T-099 shelf check. The isolated build and workspace build matched across all 11 static assets. The extracted static and DBT evidence ZIPs verified under `test-results/lc-07/dec4-final-work/packages/`. [Measured build](gates/lc-07-dec4-operator-review.md) · [Screen-reader evidence](nvda-2026-12-04-operator-review.json)

Codex recorded a fresh local app walkthrough from that measured build and appended a visual excerpt of the Kiro receipt requirements and the observed startup hook record. The resulting preview is 2:07 at 1920 × 1080 with local synthetic narration and separate English captions. Video and audio decoded in full. The review copy is retained at `test-results/lc-07/dec4-final-work/walkthrough/Last-Copy-narrated-preview.mp4`.

## 2026-12-04 · Round-four measured build closeout

Codex retained build `296571bf` and the recorded browser and NVDA results. AGY CLI reviewed the documentation and proof gaps. Codex corrected Kiro's spec order, replaced the older README screenshot with a capture from the current build, removed old media from the current walkthrough, and documented the verifier's compatibility limits. Kiro CLI wrote the requirements, design and tasks for five deferred findings. The tasks remain open. [Kiro evidence](kiro.md) · [Known limits](open-issues.md) · [AGY disposition](../../CONSULTATION.md)

The proof checker rejected nine stale claims or links and accepted the genuine complete and incomplete records. A clean dependency install from a 415-file local source inventory passed typecheck and 230 unit tests and reproduced all 11 production files byte for byte. The 104 fingerprint inputs and the embedded reviewed case retain their bytes under Git's three autocrlf settings. The approved 69-file fixture inventory and the offline Cedar Street package verified. The package reports 18 of 18 matched, with L-1020 held for shelf check T-099. The browser and NVDA suites remain the recorded measurements of the identical production build. No Git staging, commit or publication occurred in this pass. [Measured build](gates/lc-07-dec4-operator-review.md)

## 2026-12-04 · Round-four Q1 genuine releases

Kiro CLI authored the six positive DBT and FPT regressions in `tests/domain/release.test.ts` using in-memory copies of the synthetic DBF fixtures. Codex ran them against the prior verifier and confirmed all six failed for the three reported reasons. Codex changed `src/verify/decision-bindings.ts` to use archived item codes for source checks and to bind closure proof to the item selected by that decision or its own archived item. All six cases pass integrity and exact-source replay. AGY CLI cross-checked the implementation and ran the 47 focused release tests.

Typecheck and all 236 tests passed, the 69-file fixture key verified and all 70 generated inputs reproduced. Windows Chromium and WSL Firefox matched receipt bytes per profile and retained L-1020 for shelf check T-099. Chromium completed the keyboard and reflow checks and the 390 px reviewed case. NVDA passed 14 speech checkpoints and downloaded the receipt with native Enter. Codex refreshed the measured proof and saved case for build `1d8338d4`. [Measured gate](gates/lc-07-dec4-genuine-release.md) · [AGY disposition](../../CONSULTATION.md)

## 2026-12-04 · Round-four memo recovery and follow-up

Kiro CLI implemented Q6 in `src/domain/reconcile.ts` and wrote the paired-profile regressions. Codex corrected the non-memo blocker test to cite a real paired memo and observed six expected failures on the prior verifier. The browser tests reopened the stale override, used a physical-row citation, exported and replayed in DBT and FPT on Chromium and WSL Firefox. Both profiles retained L-1020 for shelf check T-099. The matching regular receipt hashes are recorded in the measured gate.

AGY CLI implemented Q8–Q10 and Q15–Q17, including unreadable-page recovery and its tests. Codex added Q11 shared-block reporting, Q12 catalogue scope disclosure with prior release compatibility, Q13 high-bit memo sampling, Q14 shared field validation and Q4/Q5/Q18 integrity hardening. AGY reviewed the combined changes. All 267 tests, typecheck and fixture checks passed. All 26 local ZIPs accepted by the prior build still pass integrity. Chromium reflow, keyboard and 12 axe checks passed. Windows foreground focus stopped two NVDA attempts before speech. The video was kept out of the work. [Measured gate](gates/lc-07-dec4-memo-recovery.md) · [AGY disposition](../../CONSULTATION.md)

## 2026-12-04 · LC-07 native screen-reader follow-up

Codex ran `tests/e2e/screen-reader.mjs` with NVDA 2026.3.1 and Chrome 158.0.8127.37. All 14 speech checkpoints passed on build `9a74a11e`. NVDA read the shelf-check table, L-1020 and the T-099 action. Escape returned focus to the print button. Native Enter downloaded a replay receipt whose SHA-256 matched the recorded download and whose only held loan was L-1020. The test window held focus without an operator handoff. The browser recorded zero errors and zero post-load requests. The application build inputs were preserved. [Speech and receipt evidence](nvda-2026-12-04.json)

## 2026-12-05 · Round-four PDF and shelf-check follow-up

Codex reproduced three lost-row cases against the previous PDF grouping and implemented the bounded tolerance in `src/evidence/pdf-text.ts`. AGY CLI reviewed the neighboring-row risk, and Codex added the overlapping-run guard. The PDF tests now recover both loans in each reported input and keep close stacked text separate. Codex updated `src/export/print.ts` and `src/verify/integrity.ts` to bind recorded sample facts. Existing formats and the answer key stayed intact.

Build `8b7b4305` passed all 273 tests, typecheck, fixture verification and reproduction. All 27 previously accepted ZIPs still passed. Both memo profiles reopened and replayed with matching receipt bytes per profile in Windows Chromium and WSL Firefox, with L-1020 held for shelf check T-099. The 390 px, keyboard, reflow and axe checks passed. Both native speech attempts stopped before NVDA started because the test browser lacked foreground focus. [Measured gate](gates/lc-07-dec5-pdf-sample.md) · [AGY disposition](../../CONSULTATION.md)

## 2026-12-05 · Pre-submission review and commit staging (Claude Code)

Claude Code reviewed build `8b7b4305` before submission. Typecheck, all 273 tests and a scratch build matching `dist/` passed. In Chromium, the reviewed Cedar Street case showed 18 of 18 matched with L-1020 held, the Proof page showed `8b7b4305`, and Verify release reached Replay matched with zero console errors and zero external requests. The round-four probes found that integrity and replay accept 132 of 132 generated genuine releases. Integrity alone rejects nine of eleven tampering classes in every case.

Twenty-seven tracked build inputs had been committed with their carriage returns removed, and Git's cache reported them as unchanged. A plain `git add -A` would have published build `a145e881` without the measured proof or the reviewed example. Claude Code staged those files with `git add --renormalize`, which keeps their bytes. The commit candidate now reproduces build `8b7b4305`. It also added two replay-only limits to [open issues](open-issues.md). No application source changed.

## 2026-12-05 · Frozen build and NVDA verification

Codex froze build `8b7b4305` with a local SHA-256 inventory of 429 files, including 104 fingerprint inputs and 11 measured production assets. NVDA 2026.3.1 in Chrome 158.0.8127.37 passed all 14 speech checkpoints on those assets. It read the shelf-check table, returned focus to the print button with Escape, and announced the matched replay and receipt availability. Native Enter downloaded a receipt that retained only L-1020 for shelf check T-099. The hash matched the browser harness and the run recorded zero browser errors or post-load requests. [Measured gate](gates/lc-07-dec5-pdf-sample.md) · [Native evidence](nvda-2026-12-05.json)

## 2026-12-05 · Final local demo on the frozen build

Codex recorded the app from the frozen production assets. The capture walks through the fresh review from 16 to 17 to 18, the L-1020 shelf-check sheet, the verified native-format JSON receipt, the comparison proof and the actual Kiro specification and observed startup hooks. The 144.60-second MP4 has a 1920 × 1080 H.264 picture, local synthetic AAC narration, and a separate 18-cue English VTT file. Both streams decoded in full. Codex inspected representative frames of the live review, sheet, receipt, Proof page and Kiro evidence. The media and its SHA-256 values are in the local freeze production directory. Repository staging and publication were outside this pass.

## 2026-12-05 · Vercel deployment

After the owner approved Vercel, Codex deployed the 11 hash-verified prebuilt assets for `8b7b4305`. The installed CLI was below the server's required version, so the deployment used the current CLI through npm exec in the isolated staging directory. Unauthenticated requests matched all 11 frozen asset hashes. Clean Chromium sessions completed the reviewed and fresh Cedar Street paths, verified replay and downloaded the receipt with L-1020 held. The public Proof page reported the frozen build. [Live walkthrough](https://last-copy-8b7b4305.vercel.app/?demo=reviewed) · [Measured gate](gates/lc-07-dec5-pdf-sample.md)

## 2026-12-05 · Narrated hosted walkthrough

Codex recorded the Vercel deployment for LC-07 on frozen build `8b7b4305`. A fresh Chromium session reviewed Cedar Street from 16 to 17 to 18 accepted, opened the verification sheet, exported the release and replayed it against the originals. The downloaded receipt retains L-1020 for shelf check T-099 and has SHA-256 `10eb4fae7c7fd01f85ef4392e77c18544a42fa30c646b99595184af3f8c223aa`. The recording showed the actual replay-receipt requirements and the recorded Kiro CLI startup results. [Replay receipt spec](../../.kiro/specs/replay-receipt/requirements.md) · [Observed hooks](kiro-hooks/2026-12-03-session-start.json)

The 178.00-second 1080p MP4 and its 19-cue English VTT are under the local freeze's hosted-demo output directory. The MP4 includes synthetic narration. Both streams decoded in full, representative frames were inspected, and the current Proof link check passed. No application files changed. The video remains local.

## 2026-12-05 · Final narrated submission cut

Codex edited the LC-07 recording of hosted build `8b7b4305`. The 2:58 final cut reuses the verified footage and adds opening and closing graphics, revised narration synthesized locally with Kokoro, leveled stereo audio, and embedded and separate English captions. It shows 18 printed matches and the L-1020 hold for T-099. The exported MP4 passed full video and audio decode and its SHA-256 is `1cd14a5f4bde66ad291235d945a6247729ba4dc8ba47227480f3e15001154318`. The final media is in the local hosted-demo final directory. No application source changed.

## 2026-12-05 · Hosted verification and documentation cleanup

Codex and parallel reviewers ran the LC-07 Cedar Street walkthrough against the public Vercel deployment of build `8b7b4305`. Both the reviewed example and a fresh review reached 18 matched loans, with L-1020 held for shelf check T-099. The shelf-check sheet, ZIP export, release integrity, matched replay, receipt download and Proof fingerprint passed. Clean Chromium recorded zero browser errors and zero post-load network requests.

The working-tree cleanup changed Markdown only. The original local build, the post-edit rebuild and Vercel matched byte for byte across all eleven deployed files. Typecheck, all 273 tests and the current Proof checker passed.
