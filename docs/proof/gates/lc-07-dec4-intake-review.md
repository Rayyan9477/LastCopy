# DBF numeric and PDF text intake

Measured December 4, 2026 on build `1fcf4006ff59b1da8acd784b7b6aec80066508c41296353236289f7d30d5369b`.

- Bare fractions and trailing decimal points now normalize consistently across ordinary and exponent spellings. Stored raw bytes, leading zeroes and decimal precision remain available. If an earlier release used one of the old spellings as a mapped identifier, review the normalized identifier and comparison before issuing a new release.
- PDF evidence boxes use the full extent of overlapping runs. A synthetic row containing 150,000 text fragments returned a locator and completed without a call stack error. Rotated, split and jittered rows still pass their tests.
- Typecheck and **211 tests** passed. The approved 69-file answer key verified, and all 70 binary inputs reproduced.
- Windows Chromium 159.0.8154.6 and WSL Firefox 159.0 both replayed Cedar Street under DBT and FPT. The review moved from **16 to 18 accepted with L-1020 held for Shelf check T-099**. The receipt for each profile matched byte for byte between engines, with zero requests after load. DBT SHA-256 `7c1625824b85017cc1fbe370acf8e6bcd826f452167eebd41c9330088bb50569`. FPT SHA-256 `e094958f1a0677d6811d27bf196185a8c378720a9fa4d15e7fad13758d1ea272`.
- The prior build’s Cedar Street case reopened with the hold intact. Its release passed standalone integrity and identified the recorded build required for exact replay.
- The Chromium keyboard save, reopen and replay journey passed, along with five focus transitions, 200% zoom and 12 axe-core scans with zero serious or critical findings. Window focus blocked the native NVDA check before speech began. [Accessibility record](../accessibility.md)

Codex implemented and tested these fixes. AGY CLI reviewed the outstanding intake findings and independently checked the changes. [Consultation](../../../CONSULTATION.md) · [Later operator and release verification](lc-07-dec4-operator-review.md) · [Build log](../build-log.md)
