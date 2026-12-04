# Release hardening and judge replay

Measured December 2, 2026 on build `78e1cd7a721ad6119dd06ce2136638d90a53e16abf6e5be7d892d93cacf7be65`.

## What changed

| Area | Verified behavior |
|---|---|
| Canonical release replay | Replay regenerates the complete release from the exact originals and recorded review. Every output and the manifest must match byte for byte before the receipt becomes available. |
| Physical rows | Comparison consumes the matching physical ordinal, flags surplus rows, and binds a resolved difference to the corresponding row keys. Imported duplicate-group decisions can accept one physical row at most. |
| Archive boundaries | Zero-byte memo payload locators can survive persistence, while table and field locator lengths stay positive. Two-digit date pivot entry, parsing and persistence use 0–99. |
| Judge path | The reviewed example explains the missing printed loan and the deletion-marked item. **Verify release → Load Cedar Street release → Use Cedar Street originals** generates and replays the synthetic release without external files. |

## Local verification

- The focused red run reported eight failures. The final build passed **120 tests**, and typecheck passed. The 69-file approved fixture inventory matched and all 70 binary inputs reproduced.
- The dBASE III/DBT and Visual FoxPro/FPT releases replayed twice in Windows Chromium 159.0.8154.6 and WSL Firefox 159.0. Each profile produced identical receipt bytes across browsers. The DBT receipt SHA-256 is `22019cc9be558466b61aaed6fddaa81c85fef7e1c29a54132d14030419ea2c59`. The FPT checksum is `1eb26d2b12ba4062c3273ca4ec500dadd1c558b9824de5286006d390a268cd8a`.
- The two browsers opened the reviewed demo, ran the file-free replay, and verified the build-bound Proof page. The result stayed at 18 matched with L-1020 held for **Shelf check T-099.** The browser journeys observed zero network requests after load.
- Windows Chromium passed the keyboard workflow, 12 axe scans with no serious or critical findings, actual 200% reflow, and 12 NVDA 2026.3.1 speech checkpoints. Native Enter downloaded and validated the replay receipt.
- The released files were measured in an isolated workspace copy. A fresh local install resolved the font preload for the static build. The prior evidence and 92.8-second cut were retained separately.

## Kiro and independent review

Kiro CLI wrote the steering, hardening spec, generated tests and reliability fixes in separate sessions. The fixture and domain test hooks ran in a real CLI session and emitted local results. Codex added the file-free replay and measured the build. AGY reviewed the plan, source and narration draft.

## Local packages and capture

The local static site and DBT evidence ZIPs are in `test-results/lc-07/claude-round/final-packages/`. The extracted site matched all 11 built assets byte for byte. The extracted evidence passed the independent checker. The packaged release ID is `4ddeb4d74012aae2ebde3fbd9f7884a2fc3ad1d5fe9bc65f795627015d669dba`.

The new silent capture decoded to 2,825 frames at 1920 × 1080 over 113 seconds. A decoded frame at each of the 14 cue midpoints showed its caption band. The narration script is ready for a recorded voice track and final edit. [Widescreen capture](../../demo/last-copy-widescreen.webm) · [English captions](../../demo/last-copy-widescreen.vtt) · [Narration](../../demo/narration.md)

[Hardening spec](../../../.kiro/specs/release-hardening/tasks.md) · [Kiro evidence](../kiro.md) · [Later product reliability measurements](lc-07-product-reliability.md) · [Judge draft](../../submission.md)
