# Genuine release verification

Measured December 4, 2026 on build `1d8338d43e5ae6517c6997192a941951490f37e59dc09a12bc02f55adf6df3da`.

- The verifier uses the archived loan item when checking catalogue matches and references to deleted catalogue rows. For a shelf check, it uses the item selected by the closure decision or the archived item in that decision's snapshot.
- All three genuine writer cases failed on the prior verifier and passed standalone integrity and exact-source replay on this build, in both memo profiles. Typecheck and **236 tests** passed. The approved 69-file fixture inventory verified and all 70 generated inputs reproduced.
- Windows Chromium 159.0.8154.6 and WSL Firefox 159.0 replayed both memo profiles twice. Each retained **18 accepted and L-1020 held for shelf check T-099**, with zero post-load network requests. Receipt bytes matched between engines for each profile. DBT SHA-256 `c991f0f29f9fcc63e3e75fed39d50c4076493af9bf56d613ccdb4b87706aff68`. FPT SHA-256 `fd0531aca9e8b2733f70606a4603686ef25a617e5ddc21642e146e90a48b64d6`.
- Chromium completed the keyboard journey, 200% reflow and 12 axe scans with zero serious or critical findings. The reviewed example opened at 390 px, replayed the bundled release, and offered a fresh review at 16 accepted.
- NVDA 2026.3.1 with Chrome 158.0.8127.37 passed all 14 speech checkpoints. The shelf-check table and receipt sharing disclosure were read aloud. Native Enter downloaded a receipt retaining L-1020 and its next action. [Speech and receipt evidence](../nvda-2026-12-04-genuine-release.json)

Kiro CLI wrote the six positive regression cases from its earlier spec. Codex implemented and measured the fix. AGY CLI ran the focused release suite and independently checked the verifier against the writer. [Kiro evidence](../kiro.md) · [Measured proof](../measured.json) · [Earlier build](lc-07-dec4-operator-review.md)
