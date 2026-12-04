# Reviewed Cedar Street entry

Measured 2026-12-01 on production build `d377b8531f5c4fcb02c85bef8e84701da66fe9ed1358a2a6bd87a7b0f2bbebf0`.

**Open reviewed Cedar Street** and `?demo=reviewed` open the synthetic saved case produced by the normal browser review. The build embeds it only when its app fingerprint matches. The browser decodes the case, checks the bundled originals by SHA-256 and recomputes the review with the same worker and domain code as a reopened portable case. Each opening receives its own working case ID and the local draft remains available.

| Check | Observed |
|---|---|
| Reviewed result | All 18 printed rows matched. L-1020 remained held and showed “Shelf check T-099.” |
| Release and replay | The shortcut reproduced the recorded business digest when released and replayed. The regular Cedar Street release and replay tests also passed. |
| Browser and access | Windows Chromium 159.0.8154.6 and WSL Firefox 159.0 passed desktop entry, keyboard focus on the reviewed heading, direct-link entry and 390px layout. The new mobile state had zero axe violations in both browsers. The full keyboard run, 200% zoom, 12 standard axe scans and the populated Proof check passed in Chromium. |
| Separation | Opening the sample twice generated distinct working case IDs. The local draft retained its reviewer field. The fresh walkthrough still started with 16 accepted. |
| Network | The first test found a late bundled font request. After the font was preloaded, both browsers recorded zero HTTP or WebSocket requests after load through the shortcut journey. |
| Missing-build snapshot | A preliminary build without a matching snapshot opened the local archive case from the direct link. The fresh guided walkthrough remained available. |
| Corpus | Typecheck, 92 Vitest tests, the approved 69-file answer key and a clean rebuild of 70 inputs passed. The normal Visual FoxPro FPT reopen and replay also passed in both tested engines. |

[Reviewed screenshot](lc-07-reviewed-entry.png) · [Measured Proof screenshot](lc-07-current-proof.png) · [AGY review](../../../references/agy/2026-12-01-reviewed-demo.md)

## Rebuild the sample

Build and serve the app locally. Run the Chromium release pass, then the Firefox release pass using the same saved synthetic case. Run the Vitest JSON suite, accessibility checks and fixture verification/reproduction. Run `node tools/proof/write-evidence.mjs YYYY-MM-DD` with the observed date. The writer checks that the saved case and both browser runs refer to the same release basis, decisions, build and business digest before writing `measured.json` and `reviewed-case.json`. Rebuild to embed them and run `node tests/e2e/reviewed-demo.mjs chromium` and the corresponding Firefox run. The two runtime receipts are under `test-results/lc-07/`.

The three independent viewer observations and a foreground NVDA pass on this build remain pending. [Viewer protocol](../viewer-test.md) · [NVDA runner notes](lc-07-native-browser.md)

## Local recording

The refreshed cut opens on the actual matched count and the held loan, then runs the fresh review, print preview, export and replay. FFmpeg decoded 2,149 frames at 1440×1060 over 85.96 seconds. All 11 English caption intervals fall inside the recording. A later cut replaced the local recording. [December 1 judge-path recording](lc-07-judge-review.md#local-recording)
