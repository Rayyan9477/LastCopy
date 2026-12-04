# Structure

| Path | Holds |
|---|---|
| `src/formats/` | Pure byte adapters for Profiles A and B, memo readers, code-page tables |
| `src/worker/` | Bounded reads, SHA-256, adapter dispatch |
| `src/domain/` | Mapping, reconciliation, issues, decisions, labels (pure) |
| `src/evidence/` | Report rendering, text-layer proposals, ControlLines |
| `src/persistence/` | Case file encode and decode, case basis, autosave |
| `src/export/` | Release bundle, manifest, print outputs, zip |
| `src/verify/` | Integrity, replay, replay receipt |
| `src/ui/` | React screens |
| `tests/domain/` | Vitest unit and property tests; `tests/e2e/` holds Playwright suites |
| `fixtures/` | Synthetic archives and the answer key |
| `tools/` | Fixture tooling (Python) and proof checkers (Node) |
| `docs/proof/` | Build log, open issues, gates, measured evidence |
| `.kiro/` | Specs, steering, hooks |

## Guards

- The answer key is `fixtures/**/ledger/` and every `expected*.json`. Change implementation to match it. When the key looks wrong, record bytes and reasoning in `docs/proof/open-issues.md` and wait for sign-off. See `fixture-guard.md`.
- Each session is logged in `docs/proof/build-log.md`: date, tool, task, spec, files, checks, results.
- Domain and verify code stays pure. UI shows domain state and does not decide labels.
