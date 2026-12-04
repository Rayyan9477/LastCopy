# Archive intake and case recovery

Measured December 2, 2026 on build `df90c543726c4d63e81bc9db1116f7ba837084f195f75c7c9daedf3ac2200e00`.

| Area | Verified behavior |
|---|---|
| Rotated reports | PDFs with 0°, 90°, 180° and 270° page rotation produce the same loan lines and control scope. Evidence boxes follow the displayed page. If readable text cannot be positioned, the intake screen directs the operator to key the lines. |
| Legacy memo pointers | A dBASE memo pointer containing ten NUL bytes is treated as blank. Malformed pointers and invalid memo blocks still produce errors. |
| Bounded memo reads | A valid memo that exceeds the read limit produces an explicit unread-note state and retains the raw pointer. The operator sees the unread count and can confirm a companion with other readable notes. Chromium exercised this path with a 70 KiB DBT note. Both formats have boundary tests. |
| Browser and portable cases | A portable revision with a different case digest cannot autosave over the stored browser head, even when its revision number is higher. **Open as a separate case** preserves both branches, including the portable branch's decisions, source basis and excerpts. Chromium and Firefox reopened both cases independently. |

## Local verification

- The divergent-branch regression failed against the preceding build because autosave remained available. It passed against this build in Windows Chromium 159.0.8154.6 and WSL Firefox 159.0.
- Typecheck and all **132 tests** passed. The approved 69-file answer key verified, and all 70 binary inputs reproduced.
- Both browsers saved, reopened and replayed the Cedar Street case. The accepted count moved from 16 to 18. **L-1020 stayed held for a shelf check of T-099.** The DBT and FPT replay receipts matched byte for byte across browsers. The DBT receipt SHA-256 was `1bb027d68d85741226f86c806d9ba31856b4adb2c8b04eaeb225896b9b018ff7`. The FPT receipt SHA-256 was `083ba0e78c43e385102d05784e8f80f15f4d10778e2573370b01fdc194c610e4`.
- The browser runs covered changed originals, interrupted IndexedDB writes and portable downloads when storage fails. Both also passed the bundled replay and four comparisons where row errors keep the total at 18. The tested journeys recorded zero network requests after load.
- Twelve axe-core scans recorded zero serious or critical findings. Keyboard checks, 200% reflow and the 390 px reviewed-case path passed. The app's eleven static output files matched the verified isolated build byte for byte.

Kiro CLI wrote the requirements, design and tasks before implementing the PDF and memo changes and writing their tests. Codex handled the autosave fix and verification. AGY CLI reviewed the changes. Local reports are under `test-results/lc-07/product-round/`.

[Legacy intake spec](../../../.kiro/specs/legacy-intake/tasks.md) · [Later product follow-up](lc-07-product-followup.md) · [Accessibility checks](../accessibility.md) · [Kiro evidence](../kiro.md)
