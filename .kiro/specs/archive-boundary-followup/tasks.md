# Implementation Plan: archive-boundary-followup

The headless dispatcher did not start these tasks, so the checkboxes record that dispatch state. In a separate Kiro CLI turn, Kiro implemented the DBF terminator, EOF diagnostic, numeric normalization and capability tests. Codex implemented the archive-size, report-replacement and handoff changes. See [Observed execution](#observed-execution).

## Overview

The plan is test-first for Requirements 1, 2 and 5. Tests for the padded header (C5), the record-after-EOF diagnostic (C14a) and the leading-plus numeric convention (C14b) are written first in `tests/formats/capabilities.test.ts`, so the runner can record them failing against the current source. The capability-matrix tests (Requirement 3, C12) go in the same file. The four source edits follow, then the document edits: `docs/proof/capabilities.md`, `ARCHITECTURE.md` (C13) and the single comment in `tests/domain/report-setup.test.ts`. The last task is the Disposition_Record in the final response, with no file edits.

Language: TypeScript, Vitest and fast-check, matching `tests/formats/adapter.test.ts` (fixed seed convention `{ seed: 20261126, numRuns: 150 }`).

Rules for every task:

- Kiro authors tests and edits but does not run them. No task runs a shell command, a test, a typecheck or a browser suite. Codex runs them later, using the checks listed in Task 8.
- All test inputs are built in memory. Nothing under `fixtures/` and no `expected*.json` changes.
- Read each function being changed, its callers and its tests before editing (Requirement 7.7). Do not touch other tools' uncommitted work.
- Every test title contains the requirement ID and finding ID (for example `R1 C5 ...`). Every property test has a comment `// Feature: archive-boundary-followup, Property N: <text>` directly above its body.
- Do not edit `src/evidence/report.ts`, `docs/proof/measured.json`, `docs/proof/build-log.md`, `docs/proof/kiro.md`, `review/`, or `docs/demo/`.

## Tasks

- [ ] 1. Write R1 (C5) padded-header tests before the source change
  - [ ] 1.1 Add `R1 C5` example tests to a new `tests/formats/capabilities.test.ts`
    - Read `tests/formats/adapter.test.ts` and `tests/formats/boundaries.test.ts` first and reuse their in-memory table builders' conventions without editing those files. Build a minimal valid Profile_A table helper in the new file.
    - Test title `R1 C5 accepts a single NUL after an aligned terminator`: header with 0x0D at `headerLength - 2` and 0x00 at `headerLength - 1`, expecting no HEADER_INVALID, the same fields as the unpadded table, first record at `headerLength`, and `Coverage.headerBytes` equal to `headerLength`.
    - Test title `R1 C5 rejects non-recognized terminator shapes with the existing fault`: two NULs after 0x0D, a non-NUL byte after 0x0D, a misaligned 0x0D, and a last byte that is neither 0x0D nor the pair. Each expects HEADER_INVALID at locator start 8, length 2, with the existing detail text.
    - Test title `R1 C5 padded header keeps declared-length checks`: duplicate name, empty name, zero width, record length mismatch, and an M field in a version 0x03 table each still fault.
    - Test title `R1 C5 standard header unchanged`: a Standard_Header returns the same fields, `headerBytes` and no fault.
    - Test title `R1 C5 Profile B rejects a NUL pad`: a Profile_B table with the backlink terminator moved one byte later and 0x00 written after it still faults.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 6.1, 6.5, 7.8_

  - [ ] 1.2 Write property test for padded round-trip
    - **Property 1: Padded_Header round-trips to the unpadded table's observations**
    - Generate valid Profile_A tables in memory, derive the padded variant, and assert equal rows, field states, values and raw bytes, and equal diagnostic codes, with header-derived byte offsets shifted by exactly one. Include generated truncations and declared-count edits and assert Coverage_Identity.
    - Fixed seed, at least 100 runs.
    - **Validates: Requirements 1.1, 1.2, 1.8, 6.2**

  - [ ] 1.3 Write property test for rejected terminator shapes
    - **Property 2: Only the two recognized Profile_A terminator shapes are accepted**
    - Mutate a valid Profile_A header with zero, two or more NUL pad bytes, one non-NUL pad byte, a misaligned 0x0D, or a bad final byte, and assert HEADER_INVALID at start 8, length 2 with the existing detail text.
    - **Validates: Requirements 1.4, 6.2**

  - [ ] 1.4 Write property test that Profile B never accepts a NUL pad
    - **Property 3: Profile_B never accepts a NUL-padded terminator**
    - Apply the NUL-pad mutation to generated valid Profile_B tables and assert a fault in every case.
    - **Validates: Requirements 1.6, 6.2**

- [ ] 2. Write R2 (C14a) record-after-EOF tests before the source change
  - [ ] 2.1 Add `R2 C14a` example tests to `tests/formats/capabilities.test.ts`
    - Test title `R2 C14a raises RECORD_AFTER_EOF for exactly one record width after EOF`: one diagnostic, byte range starting at the first byte after 0x1A and spanning the full tail, `recordOrdinal` equal to `observedRows + 1`, detail stating whole record widths and remaining bytes, `sourceSha256` and table role present.
    - Test title `R2 C14a does not raise RECORD_AFTER_EOF for recordLength - 1 bytes`: no such diagnostic, Coverage unchanged.
    - Test title `R2 C14a second 0x1A inside the tail adds nothing`: no extra row, field, or EOF diagnostic from the second marker, and `rows` unchanged.
    - Test title `R2 C14a coverage shape unchanged`: Coverage_Identity holds, `rows.length` equals `observedRows`, `unreadTailBytes` equals the tail length, `truncatedOrdinal` undefined.
    - Test title `R2 C14a absent EOF with partial tail keeps TRUNCATED_RECORD only` and `R2 C14a unreadable table raises no RECORD_AFTER_EOF` (HEADER_INVALID and UNSUPPORTED_VERSION inputs).
    - The tests reference the code through the diagnostic code string, so they compile before `types.ts` grows; compare `diagnostics.map((d) => d.code)` to string literals.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 6.1, 6.5_

  - [ ] 2.2 Write property test for the whole-record threshold
    - **Property 4: RECORD_AFTER_EOF fires exactly at the whole-record threshold**
    - Append a generated number of bytes after a 0x1A on a valid table. Assert exactly one diagnostic with the expected locator and detail when the length is at least `recordLength`, and none below it.
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.6, 6.3**

  - [ ] 2.3 Write property test for coverage invariants
    - **Property 5: Coverage identity and shape are unaffected by the new diagnostic**
    - For the same generator, assert Coverage_Identity, `rows.length` equal to the baseline row count, `unreadTailBytes` equal to the appended length, and `truncatedOrdinal` undefined.
    - **Validates: Requirements 2.5, 6.3**

  - [ ] 2.4 Write property test for absent EOF
    - **Property 6: An absent EOF marker never raises RECORD_AFTER_EOF**
    - Generate partial-record tails with no 0x1A and assert TRUNCATED_RECORD appears and RECORD_AFTER_EOF does not.
    - **Validates: Requirements 2.7**

  - [ ] 2.5 Write property test for unreadable tables
    - **Property 7: An unreadable table never raises RECORD_AFTER_EOF**
    - Generate headers that produce HEADER_INVALID or UNSUPPORTED_VERSION, with and without trailing bytes, and assert the code never appears.
    - **Validates: Requirements 2.8**

- [ ] 3. Write R5 (C14b) leading-plus tests before the source change
  - [ ] 3.1 Check existing expectations for a leading plus in non-exponent numbers
    - Read-only text search (grep and file reads, no shell) of `tests/` and `fixtures/**/expected*.json` for numeric values or `decodeScalar` assertions that start with `+`, and read `tests/formats/boundaries.test.ts` numeric assertions.
    - If any existing test or fixture requires the non-exponent form to keep its plus, tasks 3.2, 3.3 and 5.4 switch to Requirement 5.5: assert current behavior for both forms as a documented difference and leave `scalars.ts` unchanged, and the Disposition_Record names the file and reason. Otherwise proceed with the stripping behavior.
    - _Requirements: 5.5, 5.7, 7.7_

  - [ ] 3.2 Add `R5 C14b` example tests to `tests/formats/capabilities.test.ts`
    - `decodeScalar` numeric cases: `+5` gives `5`, `+5.50` gives `5.50`, `+5e0` gives `5`, `-5` unchanged, `-5e0` unchanged, ` -12.340` gives `-12.340`, `7.8e-05` gives `0.000078`, `1e99999` malformed, exponent beyond 255 malformed, result wider than 255 characters malformed, leading and trailing zeros preserved.
    - Cases `.5` against `.5e0` and `5.` against `5.e0` stay as today; assert current values and label them as not addressed.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.6, 6.1, 6.5_

  - [ ] 3.3 Write property test for plus-sign agreement
    - **Property 8: A redundant leading plus is dropped in both numeric forms**
    - Generate valid unsigned decimal strings, optionally with fraction and exponent within range, and assert decoding with a leading `+` equals decoding without it, in plain and exponent forms.
    - **Validates: Requirements 5.3, 6.4**

  - [ ] 3.4 Write property test for minus-sign preservation
    - **Property 9: A leading minus is preserved in both numeric forms**
    - Same generator, asserting the `-` prefixed decode equals `-` followed by the unsigned decode, in both forms.
    - **Validates: Requirements 5.4, 6.4**

- [ ] 4. Write R3 (C12) capability-matrix tests in `tests/formats/capabilities.test.ts`
  - [ ] 4.1 Version, memo and code-page tests
    - `R3 C12 version 0x31 yields no profile and one UNSUPPORTED_VERSION at byte 0 length 1`, with no rows.
    - `R3 C12 version 0x03 without memo reads as Profile A` (no memo diagnostics) and `R3 C12 version 0x03 declaring an M field yields HEADER_INVALID`.
    - `R3 C12 unsupported code-page mark raises CODEPAGE_UNSUPPORTED at byte 29 length 1` and raw field bytes stay unchanged.
    - _Requirements: 3.1, 3.2, 3.3, 3.8_

  - [ ] 4.2 Logical field tests
    - `R3 C12 L field holding ? yields value unknown`; T, Y, F and N yield booleans; another byte yields `malformed`.
    - _Requirements: 3.4, 3.8_

  - [ ] 4.3 Nullable-field bit tests
    - `R3 C12 two nullable fields take null bits 0 to 7 and a further field reads bit 8 from the second _NullFlags byte when the bitmap is two bytes wide`.
    - `R3 C12 one-byte _NullFlags yields null-unsupported with NULL_STATE_UNSUPPORTED for a field beyond bit 7`.
    - _Requirements: 3.5, 3.8_

  - [ ] 4.4 V, Q and W field tests
    - `R3 C12 V, Q or W field disables _NullFlags inference`: each nullable field yields `null-unsupported` with NULL_STATE_UNSUPPORTED and the V/Q/W field raises UNSUPPORTED_FIELD_TYPE. Parametrize over the three types.
    - _Requirements: 3.6, 3.8_

  - [ ] 4.5 Timestamp (T) field boundary tests
    - Cases: all-zero payload (blank), first valid Julian day (year 1), last valid day of year 9999, one day past year 9999 (malformed), Julian day 0 with non-zero milliseconds (malformed), milliseconds equal to 86,400,000 (malformed).
    - Compute expected values inside the test from the documented Julian-day epoch, with no import from `src/` for the calendar arithmetic.
    - _Requirements: 3.7, 3.8_

- [ ] 5. Make the four source edits in the Source_Allowlist
  - [ ] 5.1 Add `'RECORD_AFTER_EOF'` to `DiagnosticCode` in `src/formats/types.ts`
    - Read the union at `types.ts:19-25` and append the member after `'MEMO_PAYLOAD_LIMITED'`. No other type changes.
    - _Requirements: 2.10, 7.1, 7.5_

  - [ ] 5.2 Accept the Padded_Header in `inspectHeader` (`src/formats/header.ts`)
    - Read `header.ts` and its callers and tests. Add the Profile_A-only `headerLength - 2` candidate: accept when it is an Aligned_Terminator, `bytes[headerLength - 2] === 0x0d` and `bytes[headerLength - 1] === 0x00`. The accepted offset bounds the descriptor loop. Keep the Standard_Header path, the Profile_B math, the `HEADER_INVALID` locator (start 8, length 2) and its detail text unchanged.
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 7.1, 7.5_

  - [ ] 5.3 Raise `RECORD_AFTER_EOF` in `adaptDbf` (`src/formats/adapter.ts`)
    - Read `scopeCoverage` and `adaptDbf`. After the `EOF_MARKER_ABSENT` check, when `coverage.eofMarker === 'present'` and `coverage.unreadTailBytes >= header.recordLength`, call `diagnose('RECORD_AFTER_EOF', bytes.length - coverage.unreadTailBytes, coverage.unreadTailBytes, <detail with whole record widths and remainder>, coverage.observedRows + 1)`. Leave `scopeCoverage`, the row loop and Coverage untouched. The block stays after the early returns for unreadable tables.
    - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.11, 7.1_

  - [ ] 5.4 Drop a redundant leading plus in the non-exponent numeric form (`src/formats/scalars.ts`)
    - Read `decodeNumeric` and `decodeScalar`. Change the non-exponent return to `(sign === '-' ? '-' : '') + value.slice(sign.length)`. Leave the regex, the exponent branch and the malformed logic unchanged. Skip this edit and keep current behavior only if Task 3.1 found a requirement for the plus, as Requirement 5.5 states.
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 7.1_

- [ ] 6. Checkpoint - source and tests are authored
  - Confirm by reading the files that every new test title cited in the plan exists in `tests/formats/capabilities.test.ts`, that the four source edits match the design, and that no file outside the allowlists was edited. Kiro does not run tests; Codex runs them (Task 8). Ask the user if questions arise.
  - _Requirements: 6.5, 7.1, 7.2, 7.3, 7.4, 8.2_

- [ ] 7. Documentation corrections
  - [ ] 7.1 Correct the pdfjs claim in `ARCHITECTURE.md` (C13)
    - Before editing, search `node_modules/pdfjs-dist/build/pdf.mjs` and `node_modules/pdfjs-dist/build/pdf.worker.mjs` by text (grep tool, no shell) for `isEvalSupported`, `eval(` and `new Function(`, and keep the result for the Disposition_Record.
    - Read the line 124 paragraph, then state that `isEvalSupported: false` has no effect in pdfjs-dist 6.5.438 and name the two protections: the 6.x build has no `eval` or `new Function` font path, and the production CSP omits `unsafe-eval`. Keep the XFA, read-only report evidence and CSP statements.
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 7.3_

  - [ ] 7.2 Add the single comment in `tests/domain/report-setup.test.ts`
    - Read the file around line 125. Add one comment above the test that begins `it('pins a patched PDF reader, disables XFA and excludes unsafe-eval in the production CSP'` stating that `isEvalSupported: false` has no effect in pdfjs-dist 6.5.438 and that the CSP assertion is the protection. Change no assertion, title, import or other line. Leave `src/evidence/report.ts` unchanged.
    - _Requirements: 4.5, 4.6, 7.2_

  - [ ] 7.3 Update `docs/proof/capabilities.md` (C12)
    - Read the whole file first. For every cell covering criteria 3.1 to 3.7, name the exact file `tests/formats/capabilities.test.ts` and the exact test title written in Tasks 4.1 to 4.5.
    - Replace each proof reference to a test or probe that does not exist ("independent scalar probe", "two-nullable-field probe", "source inspection") with a link to a new test or the statement that the claim is unproven.
    - Add rows for the Padded_Header (Profile A, citing the `R1 C5` titles), the `RECORD_AFTER_EOF` diagnostic (citing the `R2 C14a` titles) and the leading-plus numeric convention (correct the "Both | N" row, citing the `R5 C14b` titles).
    - Update the opening date line and add a line saying the tests were authored and have not been executed by Kiro until a Codex run is recorded.
    - _Requirements: 3.9, 3.10, 3.11, 3.12, 6.1, 7.3, 8.3_

- [ ] 8. Checkpoint - hand off to Codex
  - Codex runs the checks; Kiro runs none and claims no result. Record in the hand-off that Requirements 1, 2 and 5 change files under `src/`, so the Build_Fingerprint changes and the Proof page and reviewed demo stay hidden until Codex re-measures `docs/proof/measured.json`. Requirement 4 edits change no file under `src/` and do not change it.
  - Checks for Codex: `node node_modules/vitest/vitest.mjs run tests/formats/boundaries.test.ts tests/formats/capabilities.test.ts tests/formats/adapter.test.ts tests/domain/report-setup.test.ts`, `npm test`, `npm run typecheck`, `python tools/fixtures/check_answer_key.py`, `npm run fixtures:verify`. Codex also runs the R1 and R2 tests against the unmodified source first and records that they fail for the stated behavior (Requirement 6.5).
  - _Requirements: 6.5, 6.6, 8.1, 8.2, 8.3, 8.4_

- [ ] 9. Record evidence and the technical disposition of the whole review in the final response
  - Make no file edits in this task. Read `review/2026-12-02-judge-review.md`, `review/2026-12-02-execution.md` and `docs/proof/gates/lc-07-product-reliability.md` (read only).
  - The final response lists every changed file grouped as source, tests and documents, states that the tests were authored and not executed by Kiro, lists the Codex checks above, and reports the pdfjs text-search result from Task 7.1 and the Task 3.1 outcome.
  - The final response gives one disposition for every finding: B1 to B5, I1 to I9, C1 to C14 (C14 split into a to f) and every item in "Minor and polish". Each is exactly one of agree, disagree with evidence, or already fixed with a path (citing the execution record or the product-reliability gate). Deferrals carry a reason.
  - State what this spec changed for C5, C12, C13, C14a and C14b, and the reason C14c to C14f are out of scope. Mark each finding that changes the Build_Fingerprint. Do not claim any finding fixed on the strength of an unexecuted test. Do not quote or paraphrase the review's self-critique into any repository file.
  - _Requirements: 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7_

## Observed execution

Kiro CLI generated this spec in requirements-first mode. The task dispatcher did not run its tasks. In a separate CLI implementation turn, Kiro edited the parser, capability matrix and test files using scoped file tools. Codex confirmed the PDF.js text-search and fixture numeric conventions, ran the two focused regressions against the preceding source and observed both fail, then verified 182 passing tests, typecheck, fixture verification and the Windows Chromium and WSL Firefox production journeys. [Measured gate](../../../docs/proof/gates/lc-07-product-followup.md)

## Notes

- There are no optional test markers: the example and property tests for Requirements 1, 2, 3 and 5 are required.
- Tasks that write to `tests/formats/capabilities.test.ts` are in separate waves to avoid conflicting edits.
- Kiro authors but does not run tests, typechecks, fixtures tooling or browser suites. Codex runs them.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["3.1"] },
    { "id": 1, "tasks": ["1.1"] },
    { "id": 2, "tasks": ["1.2"] },
    { "id": 3, "tasks": ["1.3"] },
    { "id": 4, "tasks": ["1.4"] },
    { "id": 5, "tasks": ["2.1"] },
    { "id": 6, "tasks": ["2.2"] },
    { "id": 7, "tasks": ["2.3"] },
    { "id": 8, "tasks": ["2.4"] },
    { "id": 9, "tasks": ["2.5"] },
    { "id": 10, "tasks": ["3.2"] },
    { "id": 11, "tasks": ["3.3"] },
    { "id": 12, "tasks": ["3.4"] },
    { "id": 13, "tasks": ["4.1"] },
    { "id": 14, "tasks": ["4.2"] },
    { "id": 15, "tasks": ["4.3"] },
    { "id": 16, "tasks": ["4.4"] },
    { "id": 17, "tasks": ["4.5"] },
    { "id": 18, "tasks": ["5.1", "5.2", "5.4"] },
    { "id": 19, "tasks": ["5.3"] },
    { "id": 20, "tasks": ["6"] },
    { "id": 21, "tasks": ["7.1", "7.2", "7.3"] },
    { "id": 22, "tasks": ["8"] },
    { "id": 23, "tasks": ["9"] }
  ]
}
```
