# Release hardening: tasks

Order: tests that fail first, then fixes. No commits, push, deploy or re-measurement. The hook runs are recorded separately from the original implementation. [Observed December 3 Kiro session](../../../docs/proof/kiro-hooks/2026-12-03-session-start.json)

- [x] 1. Read first
  - Read `src/verify/replay.ts`, `src/verify/integrity.ts`, `src/export/bundle.ts`, `src/domain/control-comparison.ts`, `src/domain/mapping.ts`, `src/formats/memo.ts`, `src/persistence/case-basis.ts` and the tests that cover them.
  - Run `python tools/fixtures/check_answer_key.py` and the two focused domain test files for a baseline.
- [x] 2. Write failing tests (R5.1)
  - [x] 2.1 R1/C1 examples and property in `tests/domain/release.test.ts`
  - [x] 2.2 R2/C2 example and property in `tests/domain/reconcile.test.ts`
  - [x] 2.3 R3/C3 and R4/C10 tests in `tests/domain/release.test.ts` and `tests/domain/report-setup.test.ts`
  - [x] 2.4 Codex ran the eight red regressions and recorded the shrunk property cases in `docs/proof/kiro.md`
- [x] 3. Fix C1: replay regenerates outputs and limits through the shared generator and compares bytes (R1)
- [x] 4. Fix C2: per physical row matching in the domain and in integrity (R2)
- [x] 5. Fix C3: allow zero-length memo locators only (R3)
- [x] 6. Fix C10: one 0..99 pivot range across mapping, UI, decode and verify (R4)
- [x] 7. Compatibility check (R5.2, R5.3)
  - Existing release and receipt tests pass unchanged; Cedar Street counts and V2-O1 to V2-O4 unchanged.
  - `python tools/fixtures/check_answer_key.py` passes; `git status` shows no change under `fixtures/` or `expected*.json`.
- [x] 8. Codex ran typecheck, 120 tests and both browsers on the re-measured build. See the [verified gate](../../../docs/proof/gates/lc-07-review-hardening.md).
