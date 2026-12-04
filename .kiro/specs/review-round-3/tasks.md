# Implementation Plan: review-round-3

Kiro authored the scoped domain patch and tests. Codex ran the independent validation and recorded the results below.

## Tasks

- [x] 1. Write the spec (`requirements.md`, `design.md`, `tasks.md`)
  - Note: written after the first draft of the source and tests, not before. The order in the request was spec first.
- [x] 2. Add unit regressions to `tests/domain/review-followup.test.ts`
  - [x] 2.1 R9 unmapped branch is absent, never `VALUE_UNKNOWN`
  - [x] 2.2 R9 blank mapped branch on a live row stays visible
  - [x] 2.3 R9 policy covers a deleted, unreferenced Branch_Only_Gap row and the row ends excluded with no open issue
  - [x] 2.4 R9 unknown/malformed branch, branch plus other gap, and other gap alone are not policy-eligible
  - [x] 2.5 R10 matrix: matching page, differing page, absent mark, unsupported mark, `leave-undecoded` with and without a declared page
- [x] 3. Implement R9 in `src/domain/review-base.ts` and `src/domain/review-rules.ts`
- [x] 4. Implement R10 in `src/domain/review-base.ts`
- [x] 5. Run the new tests against the preceding source and confirm they fail for the stated behavior
- [x] 6. Run `node node_modules/vitest/vitest.mjs run tests/domain/review-followup.test.ts`, then `npm test`
- [x] 7. Run `npm run typecheck`
- [x] 8. Re-measure `docs/proof/measured.json` (Codex; the build fingerprint changed)

## Notes

- Codex reproduced three expected failures on the checkpoint, then passed the focused tests, typecheck and all 230 tests. [Measured build](../../../docs/proof/gates/lc-07-dec4-operator-review.md)
- Cedar Street L-1020 and operator-chosen holds are unchanged by these edits.
