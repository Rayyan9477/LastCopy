# LC-07 local closeout

Tested production build `7684391e186089cc57143befef20426fc8f00c0f74b66bbd27fb23f8e8fe2893` on 2026-11-27. App source and build fingerprint stayed the same. This check extends the [LC-07 local evidence](lc-07-local.md).

## Visual FoxPro DBF/FPT portability

The [local browser harness](../../../tests/e2e/local-cases.mjs) imported original Profile B files through the normal archive picker and recorded both FPT companion pairings. The operator decisions took the case from 16 to 18 accepted. The saved case reopened with identical case JSON in fresh Windows Chromium 159.0.8154.6 and Ubuntu/WSL Firefox 159.0 contexts. Both browsers attached the original DBFs, both FPTs and the PDF by recorded hash.

Each browser generated a release that bound both FPT companions and held L-1020. Changing one byte in the catalogue FPT caused replay to refuse that file. Restoring the original produced two successful replays per browser, the same business digest `ada56ee92014ab89952f263a0acf9c130aec1a8d7200f4e70e2aeeb7c9008a74`, and zero post-load HTTP or WebSocket requests. Browser console error counts were zero. Evidence is scoped to this synthetic case and the tested environments. [AGY review](../../../references/agy/2026-11-27-lc07-local-closeout.md)

With the production preview running, run `node tests/e2e/local-cases.mjs chromium` first. It also checks the dBASE III mirror input. Then use the WSL production origin and run `env LASTCOPY_TEST_URL=http://127.0.0.1:4188/ node tests/e2e/local-cases.mjs firefox` in WSL. The second run reads the same portable case and compares its digest with the Chromium receipt. Receipts are under `test-results/lc-07/`.

## Local recording and corpus

- The November 27 WebM recorded review, print preview, export, replay and Proof. FFmpeg decoded all 2,089 frames at 1440×1060 over 83.56 seconds. It had 11 English captions and no audio track. The file at the demo path was replaced on December 1. [December 1 recording evidence](lc-07-reviewed-demo.md#local-recording)
- TypeScript passed and all 92 Vitest tests passed. The approved 69-file answer key matched its frozen SHA-256 inventory, and a fresh rebuild reproduced all 70 binary inputs.

The [viewer check](../viewer-test.md) still requires three independent viewers. The [builder baseline](../results.md) satisfies the permitted builder fallback with bias disclosed. The [counterbalanced participant protocol](../participant-baseline.md) is ready if volunteers are available.

## Remaining local observations

- **NVDA on the latest build.** A new run waited 330 seconds for the dedicated Chromium window to receive foreground focus. It stopped before starting NVDA and sent no keys. The previous six current-build speech checks and the older full 11-checkpoint run remain the available evidence. Repeat with the Windows desktop operator keeping the dedicated Chrome for Testing window in front. [Native browser and screen-reader record](lc-07-native-browser.md)
- **Native Windows Firefox.** The fresh headed GeckoDriver session also failed at startup with Firefox exit status 0. Windows Chromium and Ubuntu/WSL Firefox remain the environments with verified replay.
