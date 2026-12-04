# LC-07 local follow-up

Measured 2026-11-27 on production build `7684391e186089cc57143befef20426fc8f00c0f74b66bbd27fb23f8e8fe2893`. Codex implemented and ran the checks. AGY CLI advised on the verification gate, Firefox scope and participant protocol. [AGY review](../../../references/agy/2026-11-27-lc07-local-followup.md)

| Check | Observed |
|---|---|
| Expected release ID | Before the fix, typing a different expected ID left the old integrity and replay results visible. Editing the ID now clears both. A wrong ID produces the manifest mismatch. |
| Release and original bytes | A stored ZIP with changed loan bytes is rejected with the specific `loans.jsonl` hash error. Changing a selected original clears replay immediately. A changed catalogue is rejected by hash. Valid inputs then replay and the separately reopened case bytes match the saved case exactly. |
| Report layout | The mirror PDF uses the same printed layout with Q-prefixed tools and N-prefixed members. Those identifiers previously caused the text parser to omit all 18 loan proposals. The parser now proposes the 18 loans and the total for confirmation with the report hash and source region. The approved corpus is unchanged. |
| Local file intake | Chromium 159.0.8154.6 opened the original Visual FoxPro files and the mirrored dBASE III files in fresh contexts. Each produced 32 catalogue rows, 24 physical loans, 18 printed lines and 16 accepted at initial review. The orphan was held in each case, L-1020 and L-2020 respectively. The preflight recorded zero post-load requests. |
| Release replay | Windows Chromium and Ubuntu/WSL Firefox 159.0 matched the same business digest twice, recorded zero post-load HTTP or WebSocket requests, and preserved 18 accepted and L-1020 held. |
| Firefox worker | On Ubuntu/WSL Firefox 159.0, the worker harness cancelled after 1,048,576 bytes in each profile. In-session retry returned the 24 physical rows, deletion flag and exact SHA-256 for each loan file, with the matching companion bytes transferred. |
| Windows Firefox | The bundled browser exited with code 0 before navigation in headed and headless modes. The executable also exited when called directly without Playwright and produced no screenshot. The WSL result covers Firefox behavior on that host. |
| Accessibility | The current build passed 12 Chromium axe scans, 200% zoom, the keyboard journey and the populated proof-page scan. The 11-checkpoint NVDA receipt binds the earlier build. The follow-up rerun reached NVDA initialization and stopped when the test browser did not have Windows foreground focus. |
| Participant work | The [ten-second viewer check](../viewer-test.md) and [counterbalanced baseline](../participant-baseline.md) are ready for volunteers. Participant observations are pending. |
| Corpus and automated checks | The approved 69-file corpus checksum matched, 70 inputs reproduced byte-for-byte, typecheck passed, and 92 Vitest tests passed. |

## Reproduce locally

Serve the production preview on port 4187. Run `node tests/e2e/release.mjs chromium` for the verification and persistence checks and `node tests/e2e/polish.mjs` for the keyboard and accessibility checks. Generate the mirror with `tools/baseline/mirror.py` in the project's Python environment, then run `node tests/e2e/local-cases.mjs` for the local upload preflight. The preflight and browser receipts are under `test-results/`.

For the worker-only check, `tests/browser/intake.html` is a Vite entry. Its two input pairs are fetched from the project-local `/fixtures/golden/cedar-street` path. In WSL the entry was built to `test-results/lc-07/worker-site`, the synthetic fixture directory copied under that site's `fixtures/golden`, and the site served on port 4189. The page reports PASS only after both cancel/retry checks match the source hash and physical row count. This separate harness loads its fixtures over loopback. App egress uses the production release journey above.
