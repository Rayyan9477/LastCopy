# Accessibility checks

## December 5 · PDF baseline and shelf-check validation

Chromium passed keyboard navigation, 200% reflow and 12 axe scans with no serious or critical findings on build `8b7b43054aaeced8d59877de3b3d4ba9d769da7c5997404c3f96daf660d76d5d`. Both browsers reopened and replayed Cedar Street with L-1020 held. NVDA 2026.3.1 with Google Chrome 158.0.8127.37 passed all 14 speech checkpoints on build `8b7b43054aaeced8d59877de3b3d4ba9d769da7c5997404c3f96daf660d76d5d`. It read the shelf-check table headers, L-1020, the tile saw, borrower M-0020 and the action for T-099. Escape restored focus to the print control. Native Enter downloaded a hash-verified replay receipt with L-1020 still held. The completed run needed no foreground handoff and recorded zero browser errors or post-load requests. [Speech and receipt evidence](nvda-2026-12-05.json) · [Current build evidence](gates/lc-07-dec5-pdf-sample.md)

## December 4 · Memo recovery and archive review follow-up

Chromium passed keyboard navigation, 200% reflow and 12 axe scans with no serious or critical findings on build `9a74a11e3fa7d2d7a301a6e3e4233fdbaf464042fd4a80f161b906d5ca6b1bf2`. Both browsers replayed the recovered overrides and the reviewed case. NVDA 2026.3.1 with Google Chrome 158.0.8127.37 passed all 14 speech checkpoints on build `9a74a11e3fa7d2d7a301a6e3e4233fdbaf464042fd4a80f161b906d5ca6b1bf2`. The shelf-check sheet announced L-1020, Tile saw 7in, borrower M-0020, and the T-099 shelf check. Escape returned focus to the print button. The replay announced L-1020 held and receipt availability, and native Enter downloaded the hash-checked receipt with the same hold. The completed run required no foreground handoff and recorded zero browser errors and zero post-load requests. [Speech and receipt evidence](nvda-2026-12-04.json) · [Memo recovery build](gates/lc-07-dec4-memo-recovery.md)

## December 4 · Genuine release verification

NVDA 2026.3.1 with Google Chrome 158.0.8127.37 passed all 14 speech checkpoints on build `1d8338d43e5ae6517c6997192a941951490f37e59dc09a12bc02f55adf6df3da`. The walkthrough checked the shelf-check table and receipt sharing disclosure. Native Enter downloaded a receipt retaining L-1020 and its shelf check for T-099. Chrome recorded zero browser errors and zero post-load requests. [Speech and receipt evidence](nvda-2026-12-04-genuine-release.json) · [Genuine release verification](gates/lc-07-dec4-genuine-release.md)

## December 4 · Operator recovery and release verification

NVDA 2026.3.1 with Google Chrome 158.0.8127.37 passed all 14 speech checkpoints on build `296571bfa4ef68d2d6d77cf93af188f001ca51ff03e25ecd10f225ab1e4998ec`. NVDA read the shelf-check table headers, L-1020, its tool and borrower reference, and the action for T-099. Escape restored focus to the print control. NVDA announced the held loan after replay and read the receipt sharing disclosure. Native Enter downloaded verified JSON containing L-1020 and **Shelf check T-099.** The run had zero browser errors and zero post-load requests. An earlier attempt on the same build missed three consecutive speech checkpoints when Windows moved focus away. The completed rerun checked foreground focus before each checkpoint. [Speech and receipt evidence](nvda-2026-12-04-operator-review.json) · [Operator recovery build](gates/lc-07-dec4-operator-review.md)

## December 4 · DBF numeric and PDF text intake

Chromium passed keyboard navigation, 200% reflow, five focus transitions and 12 axe-core scans with zero serious or critical findings on build `1fcf4006ff59b1da8acd784b7b6aec80066508c41296353236289f7d30d5369b`. The NVDA test window waited four minutes for Windows foreground focus. The attempt stopped before NVDA started and recorded zero speech checkpoints. [Screen-reader attempt](nvda-2026-12-04-intake.json) · [Intake verification](gates/lc-07-dec4-intake-review.md)

## December 4 · Saved-case revision history

Chromium passed keyboard navigation, 200% reflow, five focus transitions and 12 axe-core scans with zero serious or critical findings on build `be325b503114432413246648efd4c8988228b66ab2fc68dc4fb300b4ebc7c4d0`. The NVDA attempt on this build ended at the Windows foreground guard before any speech checks. The 14 completed checkpoints in the December 3 record apply to that earlier build. [Screen-reader attempt](nvda-2026-12-04-case-lineage.json) · [Saved-case revision history](gates/lc-07-dec4-case-lineage.md)

## December 3 · Decision and release verification build

NVDA 2026.3.1 with Google Chrome 158.0.8127.37 passed all 14 speech checkpoints on build `851ab145061c2bb273e37a2806702015afc1b54364173aaeef93f84a712b42b9`. Native table navigation read the L-1020 loan row, the tool and borrower columns, and the hold reason and shelf-check action. Escape restored focus to the print control. NVDA announced the matched replay and held loan. Tab reached the receipt and read the sharing disclosure. Native Enter downloaded JSON, and the verified record contained L-1020 and **Shelf check T-099.** The browser recorded zero errors and zero post-load network requests. The test used an isolated NVDA profile and required no foreground handoff. [Speech and receipt evidence](nvda-2026-12-03.json) · [Decision and release verification](gates/lc-07-dec3-review.md)

## December 2 · Report replacement and operator handoff build

Chromium passed keyboard navigation, 200% reflow and 12 axe-core scans with zero serious or critical findings on build `39ba5b2c2ea47b567c2185600f7a01b4556439611b94eb76bc68de71ae017a31`. The updated verification sheet passed the browser and print checks. The first NVDA attempt hit the foreground guard. A later run recorded 13 of 14 checkpoints, including the native receipt download. The shelf-table check reached the catalogue row before the loan row. [Report replacement build evidence](gates/lc-07-product-followup.md)

## December 2 · Archive intake and case recovery build

On build `df90c543726c4d63e81bc9db1116f7ba837084f195f75c7c9daedf3ac2200e00`, Chromium passed 12 axe-core scans with zero serious or critical findings, plus keyboard navigation and 200% reflow. The NVDA run on that build initialized, then Windows moved focus away from the test browser before the first speech checkpoint. The most recent completed speech run is recorded below. [Archive intake build evidence](gates/lc-07-product-reliability.md)

## December 2 · Release-hardening build

Windows NVDA 2026.3.1 and Chromium 159.0.8154.6 passed all 12 speech checkpoints again on build `78e1cd7a721ad6119dd06ce2136638d90a53e16abf6e5be7d892d93cacf7be65`. The live region announced the matched replay, L-1020 held, and receipt availability. Tab reached the receipt and spoke the sharing disclosure. Native Enter downloaded JSON with the recorded shelf check. The session used the same portable NVDA runtime and a fresh profile in the isolated test directory. It required no foreground handoff. [Release-hardening build evidence](gates/lc-07-review-hardening.md)

## December 1 · Windows NVDA walkthrough

On December 1, 2026, NVDA 2026.3.1 and headed Chromium 159.0.8154.6 passed all **12 speech checkpoints** on measured production build `ff8529180904ef1949966edae6882338a13a84a19dbe70b04a45ee8cefbcda68`. The test browser held foreground focus without an operator handoff. The run recorded zero network requests after load and zero browser errors.

| Checkpoint | Observed result |
|---|---|
| Skip link | NVDA read “Skip to workbench” as a link. Enter moved focus to the main landmark. |
| Browse mode | Native D and H navigation read landmarks and headings. |
| Fixture setup | NVDA announced the Cedar Street Tool Library heading. |
| Code page | NVDA read the catalogue code-page control as a combo box with CP850 selected. |
| Case date | NVDA announced the Control date label. |
| Issue and rationale | NVDA read L-1017, Item alias, and the required Rationale field. |
| Empty rationale | Enter kept preview closed, focused Rationale and announced the validation requirement. |
| Alias commit | NVDA announced the saved decision and 17 accepted. |
| Held loan | The 18-accepted state kept L-1020 held. NVDA read the orphan issue and “Shelf check T-099.” |
| Verification sheet | NVDA announced the dialog. Escape returned focus to the Print verification sheet button, which NVDA read again. |
| Matched replay | NVDA announced “Replay matched. L-1020 held. Replay receipt available.” |
| Receipt control | Tab reached “Download replay receipt, button.” NVDA read that it includes reviewer-entered next actions and to review them before sharing. |

With focus on the receipt button, native Enter triggered a browser download. The JSON matched the verified manifest, measured build and all five source-role hashes. It retained row `loans:20`, loan `L-1020` and “Shelf check T-099.” The downloaded receipt SHA-256 was `09aae09a4ac72c562915086873248e2cf32c0d83ef5c245931a43a50308a1bc5`.

The runner used native keys for screen-reader navigation and receipt activation. Playwright supplied the synthetic files and performed setup, decision and release actions. This evidence covers the named browser and screen reader and the in-app sheet dialog. The operating system print dialog and independent viewer results remain open.

Run `node tests/e2e/screen-reader.mjs` from the project with a visible Windows desktop, the extracted NVDA runtime under `test-results/lc-07-at/portable/$PLUGINSDIR/app/` and the production preview at `http://127.0.0.1:4187/`. A separate `test-results/lc-07-at/attempt-*/` directory stores each run's speech log, checkpoint report and verified download when produced. [Replay receipt verification](gates/lc-07-replay-receipt.md) · [Viewer test](viewer-test.md)

## Earlier automated verification

Measured 2026-11-27 on production build 7684391e186089cc57143befef20426fc8f00c0f74b66bbd27fb23f8e8fe2893 in Chromium 159.0.8154.6. Firefox 159.0 on local Ubuntu/WSL also passed the release and replay journey.

- Axe-core 4.14.0 returned zero violations across 12 states, including archive setup, mapping, report confirmation, review, decision preview, the sheet dialog, release, and verification. Those runs included a 200% zoom state and forced colors with reduced motion. The populated proof page was audited after the evidence was bundled and also returned zero violations.
- The keyboard-only journey entered decisions, saved the case, attached it again, released, and verified/replayed the export. File choosers opened by keyboard and Playwright supplied the original local files. Tab, Enter, J/K, E, Escape and Ctrl+Enter were exercised. The first commit advanced focus to an issue, updated the polite count status, and preserved the summary height. The verification sheet returned focus to its trigger on Escape.
- Real per-tab browser zoom was set to 200% in a disposable Chromium profile. The 1262 CSS px viewport became 631 CSS px, with 631 CSS px document width. Tab controls switched between Issues, Record and Source and the primary sheet action remained reachable.
- The first scan found a report pane that could scroll without receiving focus. Later scans caught the overly nested main landmark, a blank action-column header, and insufficient masthead contrast in forced colors. Each finding was fixed and the final audit rerun.
- Printed release handoff and sheet passed A4 and Letter glyph bounds and page-one digest checks. The in-app preview produced a populated PDF with the L-1020 and T-099 shelf checks, date boxes and the three digests.
- The ten-second trial is awaiting [three independent viewers](viewer-test.md).

Reproduce with npm run build, serve the production preview on 127.0.0.1:4187, then run npm run test:polish. Machine results are written to test-results/lc-06.

## Windows screen-reader walkthrough

Codex checked NVDA 2026.3.1 with headed Chromium 159.0.8154.6 in an interactive Windows session on build `87660ea50a82c84f936fc4920b569f79f16bc4b783a8f52162ffc116b274a08a`. Native keyboard input exercised NVDA browse mode and keyboard focus. Playwright supplied the local files and repeated the decision and release steps. The results come from NVDA's emitted speech log and checked focus, with 11 of 11 checkpoints passing after two fixes. [NVDA release](https://www.nvaccess.org/post/nvda-2026-3-1/)

| Checkpoint | Observed speech or behavior |
|---|---|
| Skip link | “Skip to workbench” was announced as a link. Enter moved focus to main and NVDA read the main landmark. |
| Browse landmarks and headings | NVDA responded to D and H with the landmark and heading in the workbench. |
| Demo setup | The setup heading was announced when Cedar Street opened. |
| Mapping | “Catalogue code page, combo box, CP850.” |
| Case date | “Control date, date edit.” |
| Issue and input | L-1017 and “Item alias” were announced. NVDA identified Rationale as a required multiline edit. |
| Empty rationale | Preview stayed closed. Focus moved to Rationale and NVDA announced “Please fill out this field.” |
| Alias decision | “Decision committed. 17 accepted loans. 4 held.” Focus moved into the issue list. |
| Held loan | With 18 accepted, NVDA announced the orphan loan as held and read “Next action · Shelf check T-099.” |
| In-app verification sheet | NVDA announced “Shelf-check verification sheet, dialog.” Escape returned focus to “Print verification sheet, button.” |
| Release replay | “Replay matched. L-1020 held.” The journey recorded zero post-load network requests and zero console errors. |

Before the fixes, the alias count was read without the commit confirmation and NVDA omitted the replay result. The revised review and verification screens keep their status regions mounted during updates. The skip link targets the active main directly.

On the follow-up build, NVDA initialized and the repeat stopped at the foreground-window guard before the first measurement. The 11 speech checkpoints stay bound to the earlier build. The scope is one screen-reader/browser pair and the in-app print preview. The walkthrough checked emitted speech. Feedback from independent screen-reader users and testing the operating system print dialog are outside the recorded coverage.

The local run used the official signed NVDA distribution with an isolated profile. For a repeat run, use Windows with a visible interactive desktop, no active NVDA process, the Vite production preview on port 4187 and the extracted NVDA runtime in `test-results/lc-07-at/portable/$PLUGINSDIR/app/`. Run `node tests/e2e/screen-reader.mjs`. The runner records checkpoints and raw speech in `test-results/lc-07-at/`. [AGY protocol review](../../references/agy/2026-11-27-lc07-nvda-review.md)

The November 27 focused retest passed the first six speech checkpoints on that day's later preview before Windows foreground focus moved away. [Native browser and focus retest](gates/lc-07-native-browser.md)
