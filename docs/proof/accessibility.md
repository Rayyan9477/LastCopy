# Accessibility checks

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

The later focused retest passed the first six speech checkpoints on the latest preview before Windows foreground focus moved away. The complete 11-checkpoint speech receipt still applies to the earlier build. [Native browser and focus retest](gates/lc-07-native-browser.md)
