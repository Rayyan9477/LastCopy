# Release hardening: requirements

## Introduction

An independent review (local file `review/2026-12-02-judge-review.md`, findings C1, C2, C3, C10) found four defects in release verification and comparison. This spec fixes them test-first. Property and example tests use synthetic in-memory values and validity checks only. No crafted exploit files, loaders or payload recipes are added. The review is guidance; it authorizes no commit, push, deploy or publication.

## Glossary

- **Release_Generator**: the one shared code path that writes each release output (`src/export/`), used by export and by replay.
- **Recorded_Release**: the manifest, its eight outputs and `manifest.limits` as stored in a release bundle.
- **Physical_Row**: one complete record in a source, identified by its physical row key (for example `loans:20`), regardless of loan ID.
- **Memo_Locator**: a locator that cites a memo block.

## Requirements

### R1 (C1): Replay regenerates and compares recorded outputs

**User story:** As a verifier, I want replay to rebuild every printable output and the limits from the recomputed run, so that the manifest hash really binds what a reader sees.

1. WHEN replay runs, THE Replay SHALL regenerate every manifest output, including `handoff.html` and `verification-sheet.html`, and `manifest.limits`, through the Release_Generator from the recomputed run.
2. THE Replay SHALL compare each regenerated output and the limits to the Recorded_Release byte for byte, and SHALL fail naming the first differing path.
3. THE Release_Generator SHALL be the only writer of print markup. THE Replay and Integrity checks SHALL NOT substitute their own markup rules for it.
4. THE export and replay SHALL agree: replaying an unmodified release produced by export SHALL pass.
5. THE Replay SHALL issue a receipt only after R1.2 passes.

### R2 (C2): Every physical row is accounted for in row-keyed comparison

**User story:** As a custodian, I want two accepted rows with one loan ID never to hide each other, so that a matched label means every row matched.

1. THE comparison SHALL account for every accepted Physical_Row individually, keyed by physical row key and not by loan ID alone.
2. WHEN two or more accepted open rows share a loan ID and the report has fewer lines for it, THE comparison SHALL match each report line to at most one row and SHALL raise NOT_ON_REPORT for each row left unmatched.
3. WHILE any such issue is open, THE label SHALL remain Reviewed with holds, and the accepted count SHALL differ from the printed count in the comparison.
4. THE Integrity check and the domain SHALL select the same Physical_Row for the same loan ID, using the physical row key and not first-wins or last-wins.
5. THE Cedar Street answer key (before 16/3/0/5, after 18/3/2/1, catalogue 30/1/1) and V2-O1 to V2-O4 SHALL be unchanged.

### R3 (C3): Empty memo locators round trip

**User story:** As a custodian, I want a memo with no text to survive release and reopen, so that my own release verifies.

1. WHEN a memo block is empty (a DBT block starting with 0x1A, or an FPT block with length 0), THE adapter SHALL record a Memo_Locator with byte length 0.
2. THE case basis and release verification SHALL accept a zero-length Memo_Locator and SHALL still require length 1 or more for every other locator kind.
3. FOR ALL memo lengths from 0 upward, encode, decode and verify of a case and release SHALL round trip.

### R4 (C10): Century pivot range is 0 to 99

**User story:** As an operator, I want the same pivot range everywhere, so that a case I can save is a case I can reopen.

1. THE mapping input, case basis decode and release verification SHALL accept an integer pivot from 0 to 99 and reject 100, negatives and non-integers.
2. WHEN a pivot outside 0..99 is entered, THE UI SHALL refuse it with a message, and no case SHALL be saved with it.

### R5: Traceability and compatibility

1. Each requirement SHALL have a test whose name contains its ID (R1 to R4) and finding ID (C1, C2, C3, C10). Each test SHALL first fail on the unfixed code, with the counterexample recorded in `docs/proof/kiro.md` and `docs/proof/build-log.md`.
2. Existing releases and replay receipts (`lastcopy.replay-receipt/1`) SHALL keep their match semantics: a release made before this change with no affected rows SHALL still pass integrity and replay, and a receipt SHALL keep its schema, fields and byte encoding.
3. Tests SHALL build inputs in memory and SHALL NOT add files under `fixtures/` or edit any `expected*.json`.
4. Changes under `src/` change the build fingerprint. THE implementer SHALL NOT edit measured proof files or claim a re-measurement. Codex re-measures.

## Traceability

| Finding | Requirement | Primary files | Test file |
|---|---|---|---|
| C1 | R1 | `src/verify/replay.ts`, `src/verify/integrity.ts`, `src/export/` | `tests/domain/release.test.ts` |
| C2 | R2 | `src/domain/control-comparison.ts`, `src/verify/integrity.ts` | `tests/domain/reconcile.test.ts` |
| C3 | R3 | `src/formats/memo.ts`, `src/persistence/case-basis.ts` | `tests/domain/release.test.ts` |
| C10 | R4 | `src/domain/mapping.ts`, `src/persistence/case-basis.ts` | `tests/domain/release.test.ts` |

## Out of scope

C4 to C9, C11 to C14, UX items, re-measurement, commits, push, deploy, publication.
