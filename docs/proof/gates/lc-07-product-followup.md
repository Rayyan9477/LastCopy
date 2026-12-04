# Report replacement and operator handoff

Measured December 2, 2026 on build `39ba5b2c2ea47b567c2185600f7a01b4556439611b94eb76bc68de71ae017a31`.

| Review finding | Verified product behavior |
|---|---|
| C5, C14a, C14b | dBASE reads a single NUL pad after an aligned descriptor terminator. A full record width of unread bytes after EOF is flagged and stays outside the register. Redundant numeric plus signs are treated consistently, and numeric precision stays exact. |
| C9 | Setup and replay preflight archive file sizes before reading the selected batch. The 250 MiB total includes both tables, memo companions and the report. Chromium blocked a 251 MiB archive selection and a 251 MiB selection with the report attached. Neither attempt started an intake worker. |
| C11 | A confirmed replacement report can carry decisions when their cited typed lines remain unique and equivalent in the comparable scope. Changed, missing or ambiguous cited lines stale the decision. The journal retains historical source provenance. Reopening and replay bind the new report hash. |
| C14d–f | The handoff lists owners from active holds. The exclusion policy skips previously reviewed rows. A source issue blocks manual row overrides and retires an existing override if the issue appears later. |
| I4 | The preview and printable shelf sheet share the same selected rows, reason, tool label when unambiguous, borrower reference and action. Digest prefixes appear in the header and full values appear below the table. |
| C12–C13 | Executable capability tests replace the former source-inspection claims. The local PDF.js bundles were checked for the obsolete option and dynamic-code patterns. The CSP assertion still checks that unsafe evaluation is excluded. |

## Cedar Street

- Typecheck and **182 tests** passed. Both focused regressions for the padded header and unread records after EOF failed on the preceding source and passed on this build.
- The approved 69-file answer key verified. Clean fixture generation reproduced all 70 binary inputs. No fixture changes were required.
- Windows Chromium 159.0.8154.6 and WSL Firefox 159.0 saved, reopened and replayed both DBT and FPT cases. Cedar Street moved from 16 to 18 accepted, with **L-1020 held for Shelf check T-099**. The DBT receipt SHA-256 was `3cd6c63e938e2ff1e7841afde2a770fd1aef6f3e0ac029a11f550ae89f5522bc` and the FPT receipt SHA-256 was `048b10c8ba633a1b868d57d1207463c39a9766a9ad35c6b996db490683bd8cd4`. Both matched across browsers.
- Each browser independently confirmed a byte-different report copy with the same 19 lines, carried the original journal without edits, reopened the portable case and replayed it against the replacement report. The sheet showed **Tile saw 7in**, **M-0020**, **Held row** and the existing action. The tested journeys made zero network requests after load.
- A4 and Letter print checks passed. Chromium passed keyboard navigation, 200% reflow and 12 axe-core scans with zero serious or critical findings. The final packaged web assets matched all eleven files in the isolated measured build byte for byte.

Kiro CLI authored the spec, format changes and capability tests. Codex implemented and tested the operator and release fixes. AGY CLI reviewed the case limits, decision carry, override and print rules, then independently checked the replacement and sheet code. Raw local results are under `test-results/lc-07/product-followup/`.

[Later decision and release verification](lc-07-dec3-review.md) · [Archive boundary spec](../../../.kiro/specs/archive-boundary-followup/tasks.md) · [Capability matrix](../capabilities.md) · [Accessibility checks](../accessibility.md)
