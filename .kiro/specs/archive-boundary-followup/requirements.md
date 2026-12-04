# Requirements Document

## Introduction

An independent review (local file `review/2026-12-02-judge-review.md`, findings C5, C12, C13, C14a and C14b) found five gaps at the edge of the DBF format readers and in the proof around them:

- C5: a dBASE header that ends `0x0D 0x00`, as some Clipper-family writers emit, gives HEADER_INVALID and the whole table is unreadable. The current check requires the descriptor terminator exactly at `headerLength - 1` (`src/formats/header.ts:56-59`).
- C14a: complete records after an early 0x1A delimiter are counted only as `unreadTailBytes`, with no dedicated diagnostic (`src/formats/adapter.ts:29-35`).
- C12: `docs/proof/capabilities.md` cites tests and probes that do not exist. The reviewer probed the code and found it behaves correctly, so the gap is missing tests.
- C13: `isEvalSupported: false` has no effect in pdfjs-dist 6.5.438, yet `ARCHITECTURE.md:124` implies a protection the code does not give.
- C14b: exact decimal handling treats a redundant leading plus differently in the non-exponent form (`' +5'` keeps the plus) and the exponent form (`'+5e0'` drops it) (`src/formats/scalars.ts:42`).

This spec reads the Profile A header more tolerantly in exactly one way, adds one diagnostic, adds executable tests for every capability the matrix claims, and corrects two documents. It never recovers untrusted bytes, never changes the Visual FoxPro backlink rule and never changes a schema string, key order or digest input. Tests use synthetic in-memory bytes and validity checks only. No crafted exploit files, loaders or payload recipes are added.

The review is guidance. It authorizes no commit, push, deploy or publication. Kiro authors the tests but does not execute them. Codex runs them later.

## Glossary

- **Header_Inspector**: `inspectHeader` in `src/formats/header.ts`. It validates the 32-byte fixed header, the descriptor area, the terminator and the declared lengths.
- **Adapter**: `adaptDbf` in `src/formats/adapter.ts`. It computes Coverage, diagnostics and row observations.
- **Scalar_Decoder**: `decodeScalar` and its numeric helper in `src/formats/scalars.ts`.
- **Profile_A**: the dBASE profile, identified by version byte 0x03 or 0x83.
- **Profile_B**: the Visual FoxPro profile, identified by version byte 0x30.
- **Standard_Header**: a header where the descriptor terminator 0x0D sits at `headerLength - 1` (Profile_A) or at `headerLength - 1 - 263` (Profile_B).
- **Padded_Header**: a Profile_A header where 0x0D sits at `headerLength - 2` and the single byte 0x00 sits at `headerLength - 1`.
- **Aligned_Terminator**: a terminator offset T with `T >= 32` and `(T - 32)` a multiple of 32, so the descriptor area is a whole number of 32-byte descriptors.
- **Coverage**: the `Coverage` object (`headerBytes`, `declaredRows`, `observedRows`, `beyondDeclared`, `missingRows`, `truncatedOrdinal`, `unreadTailBytes`, `eofMarker`).
- **Coverage_Identity**: `headerBytes + observedRows * recordLength + unreadTailBytes + (eofMarker is present ? 1 : 0)` equals the source byte length.
- **Early_EOF**: a 0x1A byte at a record boundary before the end of the source, so that bytes follow it.
- **Post_EOF_Tail**: the `unreadTailBytes` that follow an Early_EOF.
- **Post_EOF_Record_Diagnostic**: the new diagnostic code `RECORD_AFTER_EOF`, raised when a Post_EOF_Tail is at least one `recordLength` long.
- **Capability_Matrix**: the tables in `docs/proof/capabilities.md`.
- **Capability_Tests**: the Vitest tests in `tests/formats/boundaries.test.ts` or the new `tests/formats/capabilities.test.ts` that back Capability_Matrix claims.
- **Architecture_Doc**: `ARCHITECTURE.md`.
- **Source_Allowlist**: `src/formats/header.ts`, `src/formats/adapter.ts`, `src/formats/types.ts`, `src/formats/scalars.ts`.
- **Test_Allowlist**: `tests/formats/boundaries.test.ts`, `tests/formats/capabilities.test.ts` and one comment in `tests/domain/report-setup.test.ts`.
- **Doc_Allowlist**: `ARCHITECTURE.md`, `docs/proof/capabilities.md` and `.kiro/specs/archive-boundary-followup/`.
- **Build_Fingerprint**: the hash `vite.config.ts` computes over `src/`, `fixtures/golden/cedar-street/`, `index.html` and the config and package files.
- **Disposition_Record**: the final response of the last task, which states agree, disagree or already fixed for every review finding.

## Requirements

### Requirement 1: Profile A accepts one NUL after an aligned terminator (C5)

**User Story:** As a custodian with an archive written by a Clipper-family tool, I want the table to open, so that a single trailing NUL in the header does not make the whole table unreadable.

#### Acceptance Criteria

1. WHEN a Profile_A header has 0x0D at `headerLength - 2`, 0x00 at `headerLength - 1` and an Aligned_Terminator at `headerLength - 2`, THE Header_Inspector SHALL parse the descriptors between byte 32 and `headerLength - 2` and SHALL report no HEADER_INVALID fault for the terminator.
2. WHEN the Padded_Header is accepted, THE Adapter SHALL start the first record at `headerLength` and SHALL report `Coverage.headerBytes` equal to `headerLength`.
3. WHEN the Padded_Header is accepted, THE Header_Inspector SHALL apply the same declared-length checks as for a Standard_Header: `headerLength` not beyond the source length, `recordLength` equal to the deletion byte plus the declared field widths, a non-empty unique field name, a non-zero width and no memo field in a version 0x03 table.
4. IF a Profile_A header does not match the Standard_Header form or the Padded_Header form, THEN THE Header_Inspector SHALL return HEADER_INVALID with locator start 8, length 2 and the existing detail text. This covers two or more NUL bytes after 0x0D, a non-NUL byte after 0x0D, a 0x0D that is not an Aligned_Terminator, and a header whose last byte is neither 0x0D nor the 0x0D 0x00 pair.
5. WHEN a Profile_A header is a Standard_Header, THE Header_Inspector SHALL return the same fields, `headerBytes` and faults as before this change.
6. WHILE the table is Profile_B, THE Header_Inspector SHALL require 0x0D at `headerLength - 264` as an Aligned_Terminator, so the 263-byte backlink validation is unchanged and a NUL pad is not accepted.
7. THE Header_Inspector SHALL accept at most one of the two Profile_A forms for any byte sequence, because the Standard_Header terminator offset and the Padded_Header terminator offset differ by one and cannot both be Aligned_Terminators.
8. WHEN the Adapter reads a Padded_Header table, THE Adapter SHALL produce rows, field values and diagnostics that equal those of the same table with the pad byte removed, except for byte offsets shifted by one.

### Requirement 2: Complete records after an early EOF get a dedicated diagnostic (C14a)

**User Story:** As a custodian, I want a clear notice when complete record-sized bytes follow an early end-of-file marker, so that I know data exists that the reader did not trust.

#### Acceptance Criteria

1. WHEN the table is readable, `eofMarker` is present and the Post_EOF_Tail is at least `recordLength` bytes, THE Adapter SHALL raise one Post_EOF_Record_Diagnostic.
2. THE Post_EOF_Record_Diagnostic locator SHALL carry the table role and `sourceSha256`, a byte range that starts at the first byte after the 0x1A and spans exactly the Post_EOF_Tail, and `recordOrdinal` equal to `observedRows + 1`.
3. THE Post_EOF_Record_Diagnostic detail SHALL state the number of whole record widths and the number of remaining bytes in the Post_EOF_Tail.
4. THE Adapter SHALL keep the established EOF delimiter behavior: a record scan stops at the first 0x1A at a record boundary, and no record after that 0x1A enters `rows`.
5. THE Adapter SHALL keep Coverage unchanged by this requirement: Coverage_Identity holds, `rows.length` equals `observedRows`, `unreadTailBytes` equals the full Post_EOF_Tail and `truncatedOrdinal` stays undefined.
6. IF bytes after an Early_EOF are fewer than `recordLength`, THEN THE Adapter SHALL NOT raise the Post_EOF_Record_Diagnostic and SHALL keep the current Coverage values.
7. IF `eofMarker` is absent and the unread bytes form a partial record, THEN THE Adapter SHALL keep raising TRUNCATED_RECORD as before and SHALL NOT raise the Post_EOF_Record_Diagnostic.
8. IF the table is unreadable (HEADER_INVALID or UNSUPPORTED_VERSION), THEN THE Adapter SHALL NOT raise the Post_EOF_Record_Diagnostic.
9. THE Adapter SHALL NOT add rows, field observations, issues or decisions for bytes in a Post_EOF_Tail, and SHALL NOT scan them for a later EOF marker.
10. THE `DiagnosticCode` union in `src/formats/types.ts` SHALL include `RECORD_AFTER_EOF`.
11. THE Cedar Street golden tables and all negative cases N1 to N8b SHALL produce unchanged diagnostics, because none has a readable table with an EOF marker followed by at least `recordLength` bytes.

### Requirement 3: Every capability the matrix reports has an executable test (C12)

**User Story:** As a judge or maintainer cross-checking the matrix, I want each claim to name a test that runs, so that the matrix is evidence and not description.

#### Acceptance Criteria

1. THE Capability_Tests SHALL include a test that a version byte 0x31 table yields `profileId` null and one UNSUPPORTED_VERSION diagnostic at byte 0 length 1, with no rows.
2. THE Capability_Tests SHALL include a test that a version 0x03 table without a memo field is read as Profile_A with no memo diagnostics, and that a version 0x03 table declaring an M field yields HEADER_INVALID.
3. THE Capability_Tests SHALL include a test that a code-page mark outside the supported list raises CODEPAGE_UNSUPPORTED at byte 29 length 1 while raw field bytes stay unchanged.
4. THE Capability_Tests SHALL include a test that an L field holding `?` yields state `value` and value `unknown`, and that T, Y, F and N still yield booleans and another byte yields `malformed`.
5. THE Capability_Tests SHALL include tests that a Profile_B table with two nullable fields assigned null bits 0 to 7 and a further field with null bit 8 reads the null bit from the second `_NullFlags` byte when that field is two bitmap bytes wide, and yields `null-unsupported` with NULL_STATE_UNSUPPORTED when the `_NullFlags` field is one byte wide.
6. THE Capability_Tests SHALL include a test that a Profile_B table with a V, Q or W field disables `_NullFlags` inference, so every nullable field yields `null-unsupported` with NULL_STATE_UNSUPPORTED and the V, Q or W field raises UNSUPPORTED_FIELD_TYPE.
7. THE Capability_Tests SHALL include T field tests for the all-zero payload (blank), the first valid Julian day (year 1), the last valid day of year 9999, one day past year 9999 (malformed), a Julian day of 0 with non-zero milliseconds (malformed) and milliseconds equal to 86,400,000 (malformed). Expected values SHALL be computed in the test from the documented Julian-day epoch, independently of `src/`.
8. THE Capability_Tests SHALL build every input in memory and SHALL NOT add files under `fixtures/` or edit any `expected*.json`.
9. WHEN a Capability_Matrix cell cites a capability in criteria 3.1 to 3.7, THE Capability_Matrix SHALL name the exact test file and test title that proves it.
10. IF no real test exists for a Capability_Matrix claim, such as an "independent scalar probe", a "two-nullable-field probe" or a "source inspection" proof cell, THEN THE Capability_Matrix SHALL either link a newly written test or correct the claim to say it is unproven, and SHALL NOT keep a proof reference to a test or probe that does not exist.
11. WHEN Requirements 1, 2 or 5 change documented behavior, THE Capability_Matrix SHALL add or correct the matching row (padded header, record after early EOF, leading plus) and SHALL update the date in its opening line.
12. THE Capability_Matrix SHALL state that the tests were authored and have not been executed by Kiro, until a Codex run is recorded.

### Requirement 4: The report security claim names the real protections (C13)

**User Story:** As a reviewer of the security claims, I want the documentation to state only protections that exist, so that no claim rests on an option that does nothing.

#### Acceptance Criteria

1. THE Architecture_Doc claim at line 124 SHALL state that the `isEvalSupported: false` option has no effect in pdfjs-dist 6.5.438.
2. THE Architecture_Doc SHALL name the two protections as: the 6.x build contains no `eval` or `new Function` font path, and the production content security policy omits `unsafe-eval`.
3. THE Architecture_Doc SHALL keep the existing statements on XFA, read-only report evidence and the content security policy.
4. BEFORE the Architecture_Doc is edited, THE author SHALL inspect `node_modules/pdfjs-dist/build/pdf.mjs` and `node_modules/pdfjs-dist/build/pdf.worker.mjs` for the key `isEvalSupported` and for `eval(` and `new Function(`, and the Disposition_Record SHALL report what was found. Kiro found no match for any of the three in either file during requirements authoring (searched by text, not executed).
5. THE `tests/domain/report-setup.test.ts` file SHALL receive one comment above the test that begins at the line "pins a patched PDF reader" (about line 125) stating that `isEvalSupported: false` has no effect in pdfjs-dist 6.5.438 and that the CSP assertion is the protection. No assertion, title, import or other line SHALL change. Kiro found no existing comment on `isEvalSupported` in that file, so this adds the comment and corrects nothing else.
6. THE `src/evidence/report.ts` file SHALL stay unchanged, including the harmless `isEvalSupported: false` option.

### Requirement 5: Exact bounded decimals keep one leading-plus convention (C14b)

**User Story:** As a custodian, I want a number to read the same whether it is written `+5` or `+5e0`, so that equal numbers do not look different in review.

#### Acceptance Criteria

1. THE Scalar_Decoder SHALL keep numbers as exact decimal strings built from the source digits, with no floating-point conversion of the mantissa, fraction or result.
2. THE Scalar_Decoder SHALL keep the numeric fixture contract: ` -12.340` yields `-12.340`, `7.8e-05` yields `0.000078`, `1e99999` is malformed, an exponent beyond 255 or a result wider than 255 characters is malformed, and leading and trailing zeros in the source digits are preserved.
3. WHEN a numeric value has a redundant leading plus, THE Scalar_Decoder SHALL return the same text with no plus sign in the exponent form (`+5e0` yields `5`) and in the non-exponent form (`+5` yields `5`, `+5.50` yields `5.50`).
4. WHEN a numeric value starts with a minus sign, THE Scalar_Decoder SHALL keep the minus sign in both forms.
5. IF any existing test or fixture expectation in the repository requires the non-exponent form to keep its plus sign, THEN THE Scalar_Decoder SHALL keep the current non-exponent behavior, THE tests SHALL assert the current behavior for both forms as a documented difference, and the Disposition_Record SHALL record the file and the reason.
6. THE Scalar_Decoder SHALL leave other form differences (for example `.5` against `.5e0`, and `5.` against `5.e0`) unchanged and SHALL list them in the Disposition_Record as not addressed.
7. THE decoder change SHALL NOT alter any value in `fixtures/**/expected*.json`. Kiro found no numeric value starting with `+` in those files during requirements authoring.

### Requirement 6: Regression and property tests

**User Story:** As a maintainer, I want focused tests and generated properties for these boundaries, so that later changes cannot silently regress them.

#### Acceptance Criteria

1. THE Test_Allowlist SHALL hold one example test per Requirement 1 and Requirement 2 acceptance criterion that states a concrete byte pattern, and the test title SHALL contain the requirement ID and finding ID (for example `R1 C5`).
2. THE Capability_Tests SHALL include a fast-check property over generated Padded_Header tables with a fixed seed, whose generated inputs are built in memory from valid Profile_A tables, and which asserts: the padded table's rows and field values equal the unpadded table's; Coverage_Identity holds across generated truncations and declared-count edits; and a table with zero, two or more NUL pad bytes, or one non-NUL pad byte, yields HEADER_INVALID.
3. THE Capability_Tests SHALL include a fast-check property over generated records appended after an Early_EOF, asserting: `rows.length` equals the baseline row count; Coverage_Identity holds; `unreadTailBytes` equals the appended length; and the Post_EOF_Record_Diagnostic appears exactly when the appended length is at least `recordLength`.
4. THE Capability_Tests SHALL include a property over generated plus-signed and unsigned decimal strings asserting that the plus and exponent forms agree where Requirement 5.3 applies.
5. WHEN the tests for Requirements 1 and 2 run against the source before this spec's source changes, THE tests SHALL fail for the stated behavior and the failure SHALL be recorded by the runner. Kiro does not run them.
6. THE existing tests in `tests/formats/adapter.test.ts`, `tests/formats/intake.test.ts` and the existing tests in `tests/formats/boundaries.test.ts` SHALL pass unchanged.

### Requirement 7: Scope and file allowlists

**User Story:** As the owner of the answer key and the measured proof, I want changes confined to named files, so that no frozen artifact moves by accident.

#### Acceptance Criteria

1. THE implementation SHALL edit source only in the Source_Allowlist.
2. THE implementation SHALL edit tests only in the Test_Allowlist.
3. THE implementation SHALL edit documents only in the Doc_Allowlist.
4. THE implementation SHALL NOT edit `fixtures/` (including `fixtures/**/ledger/` and every `expected*.json`), `docs/demo/`, publishing material, Git state, `docs/proof/measured.json`, `review/`, `src/evidence/report.ts`, `docs/proof/build-log.md` or `docs/proof/kiro.md`, or any work of another tool.
5. THE implementation SHALL NOT change any schema string, key order or digest input. THE `AdapterResult` and `Coverage` shapes SHALL stay as they are, and only the `DiagnosticCode` union grows.
6. THE implementation SHALL NOT revert, overwrite or reformat the existing uncommitted changes in the working tree, which belong to other work.
7. THE implementation SHALL read each function it changes, and its callers and tests, before editing.
8. THE implementation SHALL NOT run shell commands, commit, push, deploy or publish.

### Requirement 8: Build fingerprint and honest evidence

**User Story:** As the person who signs the submission, I want the evidence trail to state what was and was not measured, so that no claim outruns the record.

#### Acceptance Criteria

1. THE spec SHALL record that Requirements 1, 2 and 5 change files under `src/`, which changes the Build_Fingerprint, which hides the Proof page and reviewed demo until Codex re-measures.
2. THE implementation SHALL NOT edit measured proof files and SHALL NOT claim a re-measurement, a passing test or a browser run.
3. THE spec and the final response SHALL say that tests were authored but not executed by Kiro, and SHALL list the checks Codex runs: `node node_modules/vitest/vitest.mjs run tests/formats/boundaries.test.ts tests/formats/capabilities.test.ts tests/formats/adapter.test.ts tests/domain/report-setup.test.ts`, `npm test`, `npm run typecheck`, `python tools/fixtures/check_answer_key.py` and `npm run fixtures:verify`.
4. WHEN Requirement 4 changes only documents and one test comment, THE spec SHALL record that this change does not alter the Build_Fingerprint.
5. THE final response SHALL list every changed file, grouped as source, tests and documents, so the owner can log it. Updates to `docs/proof/build-log.md` and `docs/proof/kiro.md` are outside this spec's allowlist and are made by the owner or Codex.

### Requirement 9: Disposition of the whole review

**User Story:** As the owner reconciling three reviewers, I want one technical disposition for every finding, so that the record shows what was agreed, disputed or already fixed.

#### Acceptance Criteria

1. THE final task SHALL produce a Disposition_Record as its final response, with no additional file edits.
2. THE Disposition_Record SHALL cover every finding B1 to B5, I1 to I9 and C1 to C14 (with C14 split into a to f), and every item in the review's "Minor and polish" section.
3. FOR EACH finding, THE Disposition_Record SHALL state exactly one of: agree, disagree with evidence, or already fixed with a path. A deferral SHALL carry its reason.
4. THE Disposition_Record SHALL start from `review/2026-12-02-execution.md` and the product-reliability gate (`docs/proof/gates/lc-07-product-reliability.md`) and SHALL cite the path that supports each "already fixed" entry.
5. THE Disposition_Record SHALL state for C5, C12, C13, C14a and C14b what this spec changed, and for C14c to C14f the reason they are out of scope.
6. THE Disposition_Record SHALL mark each finding that changes the Build_Fingerprint, as the review does, and SHALL NOT claim any finding as fixed on the strength of an unexecuted test.
7. THE Disposition_Record SHALL NOT quote or paraphrase the review's self-critique into any file under the repository.

## Traceability

| Finding | Requirement | Primary files | Test file |
|---|---|---|---|
| C5 | R1 | `src/formats/header.ts` | `tests/formats/capabilities.test.ts` |
| C14a | R2 | `src/formats/adapter.ts`, `src/formats/types.ts` | `tests/formats/capabilities.test.ts` |
| C12 | R3 | `docs/proof/capabilities.md` | `tests/formats/capabilities.test.ts` |
| C13 | R4 | `ARCHITECTURE.md`, `tests/domain/report-setup.test.ts` (one comment) | none (docs only) |
| C14b | R5 | `src/formats/scalars.ts` | `tests/formats/capabilities.test.ts` |
| All | R6, R7, R8, R9 | spec and final response | none |

## Out of scope

- C1 to C4, C6 to C11 (verified or deferred under other specs, see `review/2026-12-02-execution.md`).
- C14c to C14f (blank borrower or branch acceptance, handoff `findLast`, policy P1 replacing a hold, row overrides on rows with issues). The Disposition_Record states the reason.
- Any change to `src/evidence/report.ts`, the Visual FoxPro backlink rule, schema strings, key order or digest inputs.
- Re-measurement, browser suites, commits, push, deploy and publication.
