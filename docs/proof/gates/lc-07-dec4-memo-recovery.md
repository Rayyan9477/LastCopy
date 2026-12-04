# Memo recovery and archive review follow-up

Measured December 4, 2026 on build `9a74a11e3fa7d2d7a301a6e3e4233fdbaf464042fd4a80f161b906d5ca6b1bf2`.

- The browser reopened a stale memo-cited override in each memo profile, replaced it with a physical row citation and restored the source-derived disposition. The original decision stayed in the journal. Active source issues still block overrides and unconfirmed memos remain unavailable for citation.
- Both profiles exported and replayed the recovered case in Windows Chromium 159.0.8154.6 and WSL Firefox 159.0. Each run matched 18 printed loans and retained L-1020 for shelf check T-099. The regular Cedar Street receipts matched between engines for each profile. DBT SHA-256 `f04de06a7a9fe7f7e2cf1b8170654e2980bc7537293b3ecd9c55398091bcd630`. FPT SHA-256 `13c617985b0d4d0f3839d04060e4cc20d2a4b5997447e32b5b703dd941620562`. The recorded replay journeys made zero requests after load.
- Chromium kept file-level notices visible above the row-notice cap, focused both Verify error alerts and styled the confirmed scope button as unavailable. The keyboard journey, 200% reflow, and 12 axe scans passed with zero serious or critical findings. The reviewed example loaded and replayed at 390 px in both engines.
- Typecheck and **267 tests** passed. The locked 69-file fixture inventory verified and the 70 generated inputs reproduced. All 26 ZIPs accepted by the previous verifier passed the compatibility sweep.
- NVDA 2026.3.1 with Google Chrome 158.0.8127.37 passed all 14 speech checkpoints on this build. The shelf-check table announced the held loan and its next action. Native Enter downloaded the verified replay receipt retaining L-1020 for shelf check T-099. [Speech and receipt evidence](../nvda-2026-12-04.json)

Kiro CLI wrote the override fix and its regression tests. AGY CLI handled report recovery, intake notices and review accessibility, then reviewed the combined changes. Codex verified the patch, corrected a test setup, implemented the remaining validation and format changes and ran the browser and compatibility checks. [Measured proof](../measured.json) · [Build log](../build-log.md)
