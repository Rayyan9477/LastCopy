# Saved-case revision history and recovery

Measured December 4, 2026 on build `be325b503114432413246648efd4c8988228b66ab2fc68dc4fb300b4ebc7c4d0`.

- A portable continuation can carry multiple offline edits past a saved browser revision. Autosave still requires opt-in when importing a file. The browser checks the current revision and its history inside one IndexedDB transaction. Older or divergent files open read-only. A separate copy starts at revision 1 and preserves the decisions and cited excerpts.
- Both engines saved and reopened the portable continuation, protected two divergent branches, respected the same-case tab lock and reopened a valid save alongside malformed metadata. The direct Chromium storage test rejected a fork with a current compare-and-swap head, rejected an older revision and stale writer, and preserved the browser copy and portable download after a conflict during reopen.
- Typecheck and **209 tests** passed. The approved 69-file answer key verified and all 70 binary inputs reproduced. The isolated and workspace builds matched across all 11 static assets.
- Windows Chromium 159.0.8154.6 and WSL Firefox 159.0 both replayed DBT and FPT Cedar Street cases from **16 to 18 accepted, with L-1020 held for Shelf check T-099**. Each profile produced byte-identical receipts across the two browsers with zero network requests after load. DBT SHA-256 `ab35bdc2a9779e815f37d7a034b09d85e304271747ac47e0298ef1fd6bf2a3aa`. FPT SHA-256 `804c46e07be1bb2b17bc29a92194e24fcf91bd25681f2a07d7107cddf3eb67c7`.
- The keyboard save, open and replay journey, 200% reflow, 12 axe-core scans and five focus transitions passed in Chromium. The measured reviewed case reopened at 390 px and replayed in both engines. The NVDA attempt stopped at the foreground guard with zero speech checkpoints. [Accessibility record](../accessibility.md)

Codex implemented the changes. AGY CLI independently reviewed the design and found two recovery edge cases covered by the retest. The project and proof were rebuilt locally using synthetic inputs. [Consultation](../../../CONSULTATION.md) · [Later intake verification](lc-07-dec4-intake-review.md) · [Build log](../build-log.md)
