# Replay receipt verification

Measured on December 1, 2026, on production build `ff8529180904ef1949966edae6882338a13a84a19dbe70b04a45ee8cefbcda68`.

## Cedar Street

Review moved Cedar Street from 16 to 18 accepted. All 18 printed lines matched, and physical loan row `loans:20`, ID **L-1020**, stayed held with **Shelf check T-099.** The downloaded receipt identified the verified release and build, matched basis, decision and business digests, and all five original source roles by SHA-256. Its held rows carried the physical row key, loan ID and recorded action.

| Profile | Windows Chromium 159.0.8154.6 and WSL Firefox 159.0 | Downloaded receipt SHA-256 |
|---|---|---|
| dBASE III / DBT | Two matching downloads in each browser, byte-identical across browsers | `6982952888ea0433c0cbbdecc7c8fc7ba38e9fe8c56377a5960bf9a3f6a54942` |
| Visual FoxPro / FPT | Two matching downloads in each browser, byte-identical across browsers | `8d2abfe436d65d25c1b6dda184d274f85085a150ebf261179346cfa524f3faaa` |

The browser tests retain the downloaded JSON locally at `test-results/lc-05/chromium-replay-receipt.json` and `test-results/lc-07/profile-b-chromium-replay-receipt.json`. [Build-bound evidence](../measured.json)

## Pass/fail checks

| Check | Observed result |
|---|---|
| Replay gating | Fresh and integrity-only screens had no receipt. Changing the expected ID, release selection or selected original cleared the current receipt. Altered ZIP and source bytes were refused, including a one-byte FPT edit. The correct originals restored replay. Individual release files also supported replay. |
| Shape and data | Both profiles passed exact field checks. Structured borrower and reviewer fields, original names, decision rationales and raw bytes were absent. The download button's accessible description identifies reviewer-entered next actions. |
| Decision history | Separate tests with dated shelf evidence cleared L-1020 in both profiles. Replayed receipts then had an empty held list. The earlier action remained in journal history. Synthetic record tests covered duplicate IDs with distinct physical keys, missing IDs and absent or empty actions. |
| Portability | Saved case and release round trips passed. Exact originals matched, and the older-build case supported integrity while replay was refused. Both tested engines made zero post-load network requests in the recorded journeys. |
| Reviewed entry | The measured deep link passed in both browsers and at 390 px. It opened with 18 matches and L-1020 held, preserved a separate local draft, and offered a fresh review with 16 accepted. The Proof page showed the matching receipt SHA-256. |
| Accessibility | Keyboard-only download and 12 axe scans passed in Windows Chromium with zero serious or critical findings. The 200% reflow check passed. The first parallel headed run timed out opening a file picker, and the isolated rerun passed. |
| Corpus and build | Typecheck and production build passed. Vitest passed 101 tests. The approved 69-file answer key matched its inventory hash, and all 70 binary inputs reproduced byte for byte. |

## Tool evidence

Native Windows Kiro CLI 3.8.0 created the requirements-first spec before implementation and built the receipt and domain checks in a second CLI session. Codex independently tested the production build, and AGY CLI reviewed the contract and the Kiro-written implementation. [Kiro record](../kiro.md) · [AGY review](../../../references/agy/2026-12-01-replay-receipt.md)

NVDA 2026.3.1 and headed Windows Chromium passed 12 of 12 speech checkpoints on this build on December 1, including the spoken receipt disclosure and a verified JSON download with native Enter. The independent viewer run and native Windows Firefox remain open. The measured Firefox run used WSL. [December 1 NVDA walkthrough](../accessibility.md#december-1--windows-nvda-walkthrough)

## Local walkthrough

The refreshed walkthrough starts with the 18 matches and the hold, follows a fresh review from 16 to 18, and clicks the receipt download before opening Proof. Full decode returned 2,320 frames at 1440×1060 over 92.80 seconds. The 12 caption midpoints showed their visible caption bands. The receipt scene shows the download button, matched status and held loan together. [Recording](../../demo/last-copy-local.webm) · [English captions](../../demo/last-copy-local.vtt)
