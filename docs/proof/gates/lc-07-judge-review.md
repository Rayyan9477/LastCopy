# LC-07 judge review verification

Measured 2026-12-01 on production build `2d275e47c33b27d1ab0836650e25494f9a266510066065c7db22d2efef36ffd2`. See the [judging review and fix details](../../judge-review.md).

- Before changes, Chromium reproduced the stale T-099 instruction for the current T-097 orphan, a preselected acceptance for a stale duplicate group, and a missing print button in the unresolved review.
- The four focused regression paths passed in Windows Chromium and WSL Firefox. They cover the stale hold, the three-row duplicate hold commit, unresolved printing with return focus, and source-only printing. The changed archive buffers were synthetic in-memory test inputs. [Browser checks](../../../tests/e2e/review-edge-cases.mjs)
- A Chromium production build with the previous snapshot opened a clear unavailable state on `?demo=reviewed` and started the fresh workflow when requested.
- On the rebuilt measured app, both browsers opened the reviewed demo to 18 matched and L-1020 held, preserved an independent local draft, opened the 16-accepted fresh workflow and verified the same release by replay. Both passed the 390px scan with zero axe violations and zero post-load requests.
- Both normal Cedar Street profile journeys preserved L-1020 and the expected digest. The FPT test rejected the changed memo and accepted the original on retry. Typecheck and 92 Vitest tests passed. The approved 69-file answer key verified and 70 inputs reproduced byte for byte.
- Chromium completed the regular keyboard review, 200% zoom, twelve accessibility scans and the populated Proof page check. The current Proof screenshot includes V2-O4's omitted L-1016 and extra L-1021 at a total of 18.
- Native Windows Firefox and the independent viewer trial remain open. The later replay receipt build has its own completed Windows NVDA walkthrough. [December 1 NVDA evidence](../accessibility.md#december-1--windows-nvda-walkthrough)

[Reviewed screenshot](lc-07-judge-reviewed.png) · [Proof screenshot](lc-07-judge-proof.png) · [AGY review](../../../references/agy/2026-12-01-judge-review.md)


## Local recording

This build's cut opened on the held loan and closed on the measured V2-O4 comparison. Full decode returned 2,304 frames at 1440×1060 over 92.16 seconds. All twelve cue midpoints showed the caption band and text. The later replay receipt changes have their own recording and measurements. [Replay receipt recording and evidence](lc-07-replay-receipt.md)
