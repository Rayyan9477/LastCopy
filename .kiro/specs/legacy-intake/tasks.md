# Implementation Plan

- [x] 1. Memo reader: `limited` result, DBT bounded scan, FPT validation order (R3.1-3.5, 3.8)
- [x] 2. Adapter and types: NUL-filled DBT pointer is blank; `memo-limited` state and `MEMO_PAYLOAD_LIMITED` diagnostic; pairing untouched by a limit (R2, R3.6, R3.7)
- [x] 3. PDF text: base and display viewports, four-corner transform, unplaced-page notice (R1)
- [x] 4. Tests in `tests/formats/boundaries.test.ts`: exact cap, valid oversize DBT/FPT, bounded ambiguous and small unterminated DBT, oversized truncated FPT, NUL-filled vs mixed pointer, usable companion, known corrupt still flips pairing
- [x] 5. Tests in `tests/domain/report-setup.test.ts`: generated one-page PDF at 0/90/180/270 (row order, scope, total, display bounds, distinct hash); zero-cell notice helper
- [x] 6. Codex ran typecheck and the 132-test Vitest suite. The answer-key verification and isolated corpus reproduction passed. The intake UI now reports unread memo fields before continuation.
