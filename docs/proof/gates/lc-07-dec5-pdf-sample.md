# PDF baseline and bundle-only shelf-check verification

Measured December 5, 2026 on build `8b7b43054aaeced8d59877de3b3d4ba9d769da7c5997404c3f96daf660d76d5d`.

- PDF intake proposed both neighboring loan rows at 8 pt with ±2 pt drift, 10 pt with ±2.5 pt drift, and 12 pt with ±3 pt drift. A close-row control kept heavily overlapping stacked text separate. All inputs were synthetic.
- Bundle integrity checks the identities and tool codes of sampled open loans, requires open loans issued after the control date on the sheet, and checks minimum sample size. The current layout also checks borrower references and the number of draws implied by the reported risk rows. Exact sample membership and source-derived risk flags are verified by replay.
- Typecheck and **273 tests** passed. The 69-file answer key verified and all 70 generated inputs reproduced. All 27 previously accepted local ZIPs still pass, covering both supported sheet layouts.
- Windows Chromium 159.0.8154.6 and WSL Firefox 159.0 reopened and replayed DBT and FPT releases with **18 of 18 matched** and **L-1020 held for shelf check T-099**. Each memo profile produced byte-identical receipts across engines. DBT SHA-256 `8f674dd75dcabc52b39a1290558263a63506334ef1c4a325dc6ebc549278fd19`. FPT SHA-256 `a5fafb19f2015dd842fdf1ca133fa22069e6937c59dc38effdc175458c6ee6c7`.
- The reviewed case and bundled replay passed at 390 px in both engines. Chromium passed keyboard navigation, real 200% reflow, and 12 axe scans with zero serious or critical findings. NVDA 2026.3.1 with Google Chrome passed all 14 speech checkpoints on the frozen build, including the shelf-check table and the native receipt download retaining L-1020 for shelf check T-099. [Speech and receipt evidence](../nvda-2026-12-05.json)

[Measured proof](../measured.json) · [Build log](../build-log.md) · [Verification limits](../open-issues.md)

## Hosted verification

Vercel serves all 11 frozen production files byte for byte. In clean Chromium contexts, the reviewed case matched 18 printed loans, showed L-1020 on the shelf-check sheet for T-099, and replayed the bundled release with the same receipt hash as the local DBT run. The fresh case moved from 16 to 18 accepted and replayed with the hold intact. Both runs had zero browser errors and zero requests after load. [Public Cedar Street walkthrough](https://last-copy-8b7b4305.vercel.app/?demo=reviewed)
