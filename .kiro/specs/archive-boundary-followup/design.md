# Design Document

## Overview

This change makes three targeted edits to the Profile A/B DBF readers and one documentation correction, closing review findings C5, C14a, C12, C13 and C14b:

1. `inspectHeader` (`src/formats/header.ts`) accepts a second Profile_A header shape — a `0x0D 0x00` pair at the end of the descriptor area instead of a bare `0x0D` — so one Clipper-family padding convention no longer makes the whole table unreadable.
2. `adaptDbf` (`src/formats/adapter.ts`) raises a new diagnostic, `RECORD_AFTER_EOF`, when a complete record's worth of bytes (or more) follow an early `0x1A` delimiter. `src/formats/types.ts` grows the `DiagnosticCode` union by one member to carry it.
3. `decodeScalar`'s numeric helper (`src/formats/scalars.ts`) drops a redundant leading `+` consistently in both the plain-decimal and exponent forms of a numeric field.
4. `docs/proof/capabilities.md` gets new rows and test citations backing every capability it claims; `ARCHITECTURE.md` and one test comment in `tests/domain/report-setup.test.ts` are corrected to say that `isEvalSupported: false` has no effect in pdfjs-dist 6.5.438, and name the protections that actually apply (no `eval`/`new Function` font path in the pinned 6.x build, and `unsafe-eval` excluded from the production CSP).

No schema string, key order, digest input, or the `AdapterResult`/`Coverage` shape changes. The `DiagnosticCode` union only grows. `src/evidence/report.ts` is untouched — its harmless `isEvalSupported: false` option stays, since removing it has no behavioral effect either way and Requirement 7.4/4.6 forbid editing that file.

## Architecture

No new modules. The change sits entirely inside the existing Profile A/B pipeline:

```
bytes --> inspectHeader (header.ts) --> { profileId, header, headerBytes, fields, fault }
                                              |
                                              v
                                   adaptDbf (adapter.ts): scopeCoverage, diagnose, readField
                                              |
                                              v
                                   AdapterResult { header, fields, rows, coverage, diagnostics }
```

`inspectHeader` currently computes one `terminator` offset per profile (`header.ts:56`: `headerLength - 1 - (visual ? 263 : 0)`) and requires `bytes[terminator] === 0x0d`. The change adds a second candidate offset for Profile_A only — `headerLength - 2` — and accepts it when the byte at `headerLength - 2` is `0x0D`, the byte at `headerLength - 1` is `0x00`, and `headerLength - 2` is itself an Aligned_Terminator (`(terminator - 32) % 32 === 0`, `terminator >= 32`). Profile_B's terminator math (`headerLength - 1 - 263`) is untouched, so no NUL pad is ever accepted there (Requirement 1.6).

`adaptDbf`'s `scopeCoverage` function already computes `unreadTailBytes` and `eofMarker` without change (Requirement 2.5 freezes Coverage). The new diagnostic is raised as an additional, independent check after `scopeCoverage` returns, conditioned on `eofMarker === 'present'` and `unreadTailBytes >= header.recordLength`. It does not touch the row-scanning loop, so no row, field, or decision is created for Post_EOF_Tail bytes, and no second EOF scan happens (Requirement 2.9) — the loop already stops at the first `0x1a` per `scopeCoverage`'s `while` condition.

`decodeNumeric` (`scalars.ts:34`) parses sign, whole, fraction and exponent via one regex match and only ever reads `sign === '-'` to prepend a minus. The fix is to strip a leading `+` from the *input* string before the regex runs (or equivalently, stop special-casing `sign` and instead normalize at entry), so both the exponent branch (which already drops `sign` unless it's `-`) and the non-exponent branch (which currently returns `value` verbatim, plus sign included) behave the same way.

## Components and Interfaces

### `src/formats/header.ts` — `inspectHeader`

- No signature change. `HeaderInspection`, `DbfHeader`, `FieldDescriptor` types are unchanged.
- New internal logic near `header.ts:56-59`:
  - Compute `standardTerminator = headerLength - 1 - (visual ? backlinkBytes : 0)` (today's value).
  - For Profile_A only, also compute `paddedTerminator = headerLength - 2`.
  - A header is accepted if either:
    - `standardTerminator` is an Aligned_Terminator (`>= fixedHeaderBytes`, `(x - fixedHeaderBytes) % descriptorBytes === 0`) and `bytes[standardTerminator] === 0x0d` — the existing Standard_Header path, now also requiring `bytes[headerLength - 1] === 0x0d` implicitly since `standardTerminator === headerLength - 1` for Profile_A (no pad byte to check beyond the terminator itself), **or**
    - (Profile_A only) `paddedTerminator` is an Aligned_Terminator, `bytes[paddedTerminator] === 0x0d`, and `bytes[headerLength - 1] === 0x00` — the new Padded_Header path.
  - Whichever terminator offset is accepted becomes the upper bound for the descriptor-parsing loop (replacing today's single `terminator` variable). All downstream checks (duplicate/empty names, zero width, cumulative offset vs `recordLength`, no memo on version `0x03`) run unchanged against that bound, because they only depend on `terminator` and `fixedHeaderBytes`.
  - If neither path matches, return the existing `failed(8, 2, 'The header length does not locate a complete descriptor area and terminator.')` — unchanged locator and detail text (Requirement 1.4).
- `headerBytes` (`Math.min(bytes.length, Math.max(fixedHeaderBytes, header.headerLength))`) is untouched: `headerLength` itself does not change for a Padded_Header, so `Coverage.headerBytes` is already `headerLength` per Requirement 1.2 with no code change needed there.

### `src/formats/adapter.ts` — `adaptDbf`

- `scopeCoverage` (`adapter.ts:21-38`) is unchanged.
- After the existing `if (coverage.eofMarker === 'absent') diagnose('EOF_MARKER_ABSENT', ...)` line (`adapter.ts:96`), add:
  ```ts
  if (coverage.eofMarker === 'present' && coverage.unreadTailBytes >= header.recordLength) {
    const wholeRecords = Math.floor(coverage.unreadTailBytes / header.recordLength);
    const remainder = coverage.unreadTailBytes % header.recordLength;
    diagnose(
      'RECORD_AFTER_EOF',
      bytes.length - coverage.unreadTailBytes,
      coverage.unreadTailBytes,
      `${wholeRecords} whole record width(s) and ${remainder} remaining byte(s) follow the end-of-file marker.`,
      coverage.observedRows + 1,
    );
  }
  ```
  This sits after the `HEADER_INVALID`/`UNSUPPORTED_VERSION` early returns (`adapter.ts:84-90`), so Requirement 2.8 (no diagnostic for an unreadable table) holds structurally — the function has already returned by this point for those cases.
  - `header.recordLength` is `0` only when the table is unreadable (profile null) or malformed, both already returned; for a readable table `recordLength` is always positive, so no `>= 0` degenerate case needs guarding.
  - The byte range start (`bytes.length - coverage.unreadTailBytes`) is "the first byte after the 0x1A" because `unreadTailBytes` in `scopeCoverage` is computed as `bytes.length - offset - Number(eof)`, i.e. it already excludes the `0x1A` byte itself.

### `src/formats/types.ts`

- `DiagnosticCode` union gains `'RECORD_AFTER_EOF'` as one new member, appended after `'MEMO_PAYLOAD_LIMITED'`. No other field of `Diagnostic`, `Locator`, `ByteRange`, `Coverage`, or `AdapterResult` changes.

### `src/formats/scalars.ts` — `decodeNumeric`

- Current signature: `decodeNumeric(value: string): Scalar`, called once from `decodeScalar` with the already-trimmed field text (`scalars.ts:67`).
- The regex at `scalars.ts:34` is `/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/u`; `sign` is captured but today only used to decide the final `-` prefix (`scalars.ts:46`), and in the non-exponent branch the function returns `{ state: 'value', value }` — the *original string*, including any leading `+` — unchanged (`scalars.ts:38`).
- Fix: in the non-exponent branch, build the returned value the same way the exponent branch already does — strip the matched `sign` group from the front and re-add only `-`:
  ```ts
  if (exponent === undefined) return { state: 'value', value: (sign === '-' ? '-' : '') + value.slice(sign.length) };
  ```
  This is the minimal change: it does not touch the regex, the exponent branch, or any of the digit/width/malformed logic, and only affects strings whose `sign` group matched `+` or `-` (an empty match for `sign` leaves `value.slice(0)`, i.e. `value`, untouched).
- No other field type (`C`, `I`, `T`, `D`, `L`) is affected; they do not go through `decodeNumeric`.

### `docs/proof/capabilities.md` and `ARCHITECTURE.md`

Documentation-only; no interface change. See File-Level Change Plan below for the exact edits.

## Data Models

No data model changes. `DbfHeader`, `FieldDescriptor`, `Coverage`, `Diagnostic`, `Locator`, `AdapterResult` keep their current shapes (Requirement 7.5). The only type-level change is the one new literal in the `DiagnosticCode` union in `src/formats/types.ts`.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

PBT applies here: `inspectHeader`, `adaptDbf` and `decodeScalar` are pure functions over byte arrays with a large input space (arbitrary header bytes, arbitrary tail lengths, arbitrary numeric strings), and the requirements already call for fast-check properties with fixed seeds (Requirements 6.2–6.4). The prework below follows that classification.

### Property 1: Padded_Header round-trips to the unpadded table's observations

*For any* valid Profile_A table and its Padded_Header variant (terminator moved one byte later, `0x0D` then `0x00` written at the new boundary, `headerLength` incremented by one), adapting the padded bytes SHALL produce the same `rows`, the same field `state`/`value`/`rawBytes`, and the same diagnostic codes as adapting the original bytes, except that every byte offset recorded in a `ByteRange` or `FieldDescriptor.offset` derived from header position SHALL be shifted later by exactly one byte relative to the padded header's own `headerBytes`.

**Validates: Requirements 1.1, 1.2, 1.8**

### Property 2: Only the two recognized Profile_A terminator shapes are accepted

*For any* byte sequence that is a mutation of a valid Profile_A header — inserting a second `0x00` after the terminator, inserting a non-NUL byte after `0x0D`, moving the lone `0x0D` off an Aligned_Terminator offset, or making the final header byte neither `0x0D` nor the `0x0D 0x00` pair — `inspectHeader` SHALL return a fault with code `HEADER_INVALID`, locator start `8`, length `2`, and the existing detail text.

**Validates: Requirements 1.4**

### Property 3: Profile_B never accepts a NUL-padded terminator

*For any* valid Profile_B table, applying the same NUL-pad mutation that Property 1 applies to Profile_A tables (moving the backlink terminator one byte later and writing `0x00` after it) SHALL still produce a fault, because Profile_B's terminator offset is always `headerLength - 1 - 263` regardless of this change.

**Validates: Requirements 1.6**

### Property 4: `RECORD_AFTER_EOF` fires exactly at the whole-record threshold

*For any* readable table with an `eofMarker` of `'present'` and any number of appended bytes after the `0x1A`, `adaptDbf` SHALL raise exactly one `RECORD_AFTER_EOF` diagnostic, with locator byte range starting at the first byte after `0x1A` and spanning the full appended length, `recordOrdinal` equal to `observedRows + 1`, and a detail string naming the whole-record count and remainder, if and only if the appended length is at least `recordLength`; for any appended length below `recordLength`, no such diagnostic SHALL appear.

**Validates: Requirements 2.1, 2.2, 2.3, 2.6**

### Property 5: Coverage identity and shape are unaffected by the new diagnostic

*For any* readable table and any appended tail after an `0x1A`, `Coverage_Identity` (`headerBytes + observedRows * recordLength + unreadTailBytes + (eofMarker is present ? 1 : 0) === sourceByteLength`) SHALL hold, `rows.length` SHALL equal `observedRows`, `unreadTailBytes` SHALL equal the full appended length, and `truncatedOrdinal` SHALL stay `undefined`.

**Validates: Requirements 2.5**

### Property 6: An absent EOF marker never raises `RECORD_AFTER_EOF`

*For any* table whose unread tail is a partial record and whose `eofMarker` is `'absent'`, `adaptDbf` SHALL raise `TRUNCATED_RECORD` as before and SHALL NOT raise `RECORD_AFTER_EOF`.

**Validates: Requirements 2.7**

### Property 7: An unreadable table never raises `RECORD_AFTER_EOF`

*For any* byte sequence for which `inspectHeader` reports a fault or an unsupported version, `adaptDbf`'s diagnostics SHALL NOT contain `RECORD_AFTER_EOF`.

**Validates: Requirements 2.8**

### Property 8: A redundant leading plus is dropped in both numeric forms

*For any* valid unsigned decimal digit string accepted by the numeric grammar (optionally with a fractional part and/or an exponent within the supported range), decoding that string with a leading `+` prepended SHALL produce the same `value` as decoding the string without the `+`, in both the plain-decimal form and the exponent form.

**Validates: Requirements 5.3**

### Property 9: A leading minus is preserved in both numeric forms

*For any* valid unsigned decimal digit string as in Property 8, decoding that string with a leading `-` prepended SHALL produce a `value` equal to `-` followed by the unsigned decoding, in both the plain-decimal form and the exponent form.

**Validates: Requirements 5.4**

### Reflection on property consolidation

Properties were consolidated from the prework as follows: 1.2 merged into Property 1 (it is implied by equal rows/fields plus correct `headerBytes`); 1.3 is covered as parametrized edge cases on top of the existing Standard_Header validation tests rather than a new property; 1.5 is covered by existing golden/negative fixture regressions, not a new property; 1.7 follows structurally from Properties 1 and 2 and is not independently testable; 2.2 and 2.3 (locator shape and detail text) were folded into Property 4's single assertion rather than split into separate properties, since they describe the same event under the same generator; 2.4 is an existing, already-tested invariant (not new behavior) and is only indirectly re-asserted via Property 5; 2.9 (no secondary EOF scan) is kept as a unit edge-case test (a tail containing a second `0x1A`) rather than a property, since it is a single structural claim, not a relation varying meaningfully across generated inputs; 2.10 and 2.11 are a type-level fact and a fixture-regression claim respectively, not PBT properties; 5.1, 5.2, 5.5, 5.6 and 5.7 are either already covered by existing unit tests, are scope/disposition notes, or are verified by the fixture tooling rather than a new property.

## Error Handling

- `inspectHeader` keeps returning the same `HeaderInspection` shape (`{ profileId, header, headerBytes, fields, fault? }`) for every input, valid or not. The new Padded_Header path adds no new fault code — a header that matches neither shape still falls through to the existing `HEADER_INVALID` branch with unchanged locator and detail text (Requirement 1.4), so callers (`adaptDbf`) need no new error-handling branch for header faults.
- `adaptDbf`'s new `RECORD_AFTER_EOF` diagnostic is additive: it is pushed onto `result.diagnostics` alongside any existing diagnostics for the same table and never replaces or suppresses `HEADER_COUNT_MISMATCH`, `TRUNCATED_RECORD`, or `EOF_MARKER_ABSENT`. Because it is gated on `eofMarker === 'present'`, it is mutually exclusive with `EOF_MARKER_ABSENT` by construction (one checks `'absent'`, the other `'present'`) and with `TRUNCATED_RECORD`'s `coverage.truncatedOrdinal !== undefined` gate, since `scopeCoverage` only sets `truncatedOrdinal` when `!eof` (`adapter.ts:33`).
- `decodeScalar`'s numeric path keeps its existing `{ state: 'malformed' }` result for anything the regex rejects; the plus-stripping fix only changes the *value* returned on the already-`'value'` path and introduces no new way to reach `'malformed'`.
- Diagnostics for invalid header or unsupported version short-circuit before any row scan, exactly as today — the new code added to `adapter.ts` sits strictly after those early `return result;` statements (`adapter.ts:85-90`), so Requirement 2.8 is enforced by control flow, not an added conditional.

## Testing Strategy

**Unit and example tests** (added to `tests/formats/capabilities.test.ts`, one example per Requirement 1/2 acceptance criterion per Requirement 6.1, titled with the requirement and finding ID, e.g. `R1 C5`, `R2 C14a`):

- A concrete Padded_Header byte pattern built from a minimal valid Profile_A descriptor set: accepted, same fields as the unpadded version (`R1 C5`).
- Concrete rejected mutations: two trailing NULs, a non-NUL byte after `0x0D`, a misaligned `0x0D`, a final byte that is neither `0x0D` nor `0x0D 0x00` (`R1 C5`).
- A concrete Profile_B table with the NUL-pad mutation applied to its backlink terminator: still faults (`R1 C5`).
- A concrete table with an EOF marker followed by exactly `recordLength` bytes: one `RECORD_AFTER_EOF` with the expected locator and detail (`R2 C14a`).
- A concrete table with an EOF marker followed by `recordLength - 1` bytes: no `RECORD_AFTER_EOF` (`R2 C14a`).
- A concrete tail containing a second `0x1A` inside the Post_EOF_Tail: no additional row, field, or EOF-related diagnostic from that second marker (`R2 C14a`, covers prework 2.9).
- `decodeScalar` examples: `'+5'` → `'5'`, `'+5.50'` → `'5.50'`, `'+5e0'` → `'5'`, `'-5'` unchanged, `'-5e0'` unchanged (`R5 C14b`).
- Capability-matrix coverage tests per Requirement 3.1–3.7 (version dispatch, memo-on-no-memo-profile rejection, code-page mark rejection, `L` field states including `?`, nullable-field byte-width behavior, V/Q/W disabling `_NullFlags` inference, `T` field boundary set) — all built in memory per Requirement 3.8.

**Property tests** (fast-check, `tests/formats/capabilities.test.ts`, minimum 100 iterations each, fixed seed per Requirement 6.2–6.4, each tagged with a comment referencing its design property):

- Property 1 (padded round-trip): generator produces a minimal valid Profile_A header/descriptor/row set in memory, derives its Padded_Header variant, and asserts rows/fields/diagnostics match modulo the one-byte offset shift.
- Property 2 (rejected terminator shapes): generator mutates a valid Profile_A header in the four ways above and asserts `HEADER_INVALID` with the fixed locator.
- Property 3 (Profile_B never pads): generator applies the same pad mutation to a valid Profile_B header and asserts rejection.
- Property 4 and 5 (EOF tail threshold and Coverage invariants): generator appends a random byte count after a synthetic `0x1A` on a valid table and asserts the diagnostic presence/absence threshold and `Coverage_Identity`.
- Property 6 (absent EOF, partial tail): generator produces a partial-record tail with no `0x1A` and asserts `TRUNCATED_RECORD` only.
- Property 7 (unreadable table never raises the new diagnostic): generator produces arbitrary malformed headers and asserts the diagnostic code never appears.
- Property 8 and 9 (plus-sign and minus-sign metamorphic properties): generator produces valid unsigned numeric strings (digits, optional fraction, optional exponent within the supported range) and asserts `decodeScalar` agrees with and without the `+`/`-` prefix as specified.

All property tests use `fast-check` (already a dependency per `tests/formats/adapter.test.ts:107-121`), run at least 100 iterations, and carry a comment of the form `// Feature: archive-boundary-followup, Property N: <property text>` directly above the test body, matching the existing fixed-seed convention in `adapter.test.ts` (`{ seed: 20261126, numRuns: 150 }`).

**Existing tests** (`tests/formats/adapter.test.ts`, `tests/formats/boundaries.test.ts`, `tests/formats/intake.test.ts`) must keep passing unchanged (Requirement 6.6) — none of them constructs a header matching the new Padded_Header shape or a tail at or above one `recordLength` after an EOF marker, and the only existing numeric-decoding assertions in `boundaries.test.ts` (`' -12.340'`, `'7.8e-05'`, `'1e99999'`) contain no leading `+`, so Property 8/9 do not disturb them (Requirement 2.11, 5.7).

## File-Level Change Plan

All edits stay within the allowlists in Requirement 7.

**Source** (`Source_Allowlist`):
- `src/formats/header.ts` — add the Padded_Header terminator candidate and acceptance logic described above (Components section). Estimated ~10–15 line change near `header.ts:56-59`.
- `src/formats/adapter.ts` — add the `RECORD_AFTER_EOF` diagnostic block after the existing `EOF_MARKER_ABSENT` check (`adapter.ts:96`). ~8 line addition, no existing line changed.
- `src/formats/types.ts` — add `'RECORD_AFTER_EOF'` to the `DiagnosticCode` union (`types.ts:19-25`). One-line addition.
- `src/formats/scalars.ts` — change the non-exponent return in `decodeNumeric` (`scalars.ts:38`) to strip a matched sign the same way the exponent branch does. One-line change.

**Tests** (`Test_Allowlist`):
- `tests/formats/boundaries.test.ts` or a new `tests/formats/capabilities.test.ts` — per Requirement 3, capability-matrix tests and the fast-check properties go in `tests/formats/capabilities.test.ts` (new file) since the requirements name it explicitly as the home for Capability_Tests; the R1/R2 example tests and properties also live there, keeping `boundaries.test.ts` untouched except where its own existing probes already prove a capability-matrix cell (cross-referenced from the matrix, not duplicated).
- `tests/domain/report-setup.test.ts` — exactly one comment added above the test beginning `it('pins a patched PDF reader, disables XFA and excludes unsafe-eval in the production CSP', ...)` at `tests/domain/report-setup.test.ts:125`, stating that `isEvalSupported: false` has no effect in pdfjs-dist 6.5.438 and that the CSP assertion is the real protection. No existing line in that file (assertion, title, or import) changes.

**Documents** (`Doc_Allowlist`):
- `docs/proof/capabilities.md` — add/correct rows for: the Padded_Header acceptance (new "Layout and fields" row under Profile A, citing the new capability test), the `RECORD_AFTER_EOF` diagnostic (new row, citing the same test file), and the leading-plus numeric convention (correct the existing "Both | N" row's Proof cell to name the new test and note the plus-sign fix). Every cell this spec touches names the exact test file and title per Requirement 3.9. Any existing cell found to cite a nonexistent test or probe (per Requirement 3.10) is corrected to either link a real test or state the claim is unproven. The opening "Updated 2026-11-26" date line is changed to the date this edit lands (Requirement 3.11). A line is added stating the tests were authored but not executed by Kiro, pending a Codex run (Requirement 3.12).
- `ARCHITECTURE.md` — correct line 124 (`- PDF.js is pinned to the 6.x version in the lockfile. The browser policy excludes **unsafe-eval**. ...`) to state that `isEvalSupported: false` has no effect in pdfjs-dist 6.5.438, and name the two real protections: no `eval`/`new Function` font path in the pinned 6.x build, and `unsafe-eval` excluded from the production CSP. The surrounding XFA, read-only report evidence, and CSP statements are kept as-is (Requirement 4.3).
- `.kiro/specs/archive-boundary-followup/` — this design document and, later, `tasks.md`.

**Not touched, per Requirement 7.4**: `fixtures/`, `docs/demo/`, `docs/proof/measured.json`, `docs/proof/build-log.md`, `docs/proof/kiro.md`, `review/`, `src/evidence/report.ts`, Git state, and any other tool's uncommitted work.

## The `RECORD_AFTER_EOF` name

The requirements' Glossary already fixes this name (`Post_EOF_Record_Diagnostic`, "the new diagnostic code `RECORD_AFTER_EOF`") and Requirement 2.10 states the `DiagnosticCode` union in `types.ts` must include it verbatim. Checking `src/formats/types.ts:19-25`, the existing sixteen members (`UNSUPPORTED_VERSION`, `HEADER_INVALID`, `HEADER_COUNT_MISMATCH`, `ROW_BEYOND_DECLARED_COUNT`, `TRUNCATED_RECORD`, `EOF_MARKER_ABSENT`, `INVALID_DELETION_BYTE`, `UNSUPPORTED_FIELD_TYPE`, `VALUE_MALFORMED`, `NULL_STATE_UNSUPPORTED`, `MEMO_FILE_MISSING`, `MEMO_POINTER_OUT_OF_RANGE`, `MEMO_BLOCK_INVALID`, `MEMO_TERMINATOR_ABSENT`, `CODEPAGE_UNDECLARED`, `CODEPAGE_UNSUPPORTED`, `MEMO_PAYLOAD_LIMITED`) contain no `RECORD_AFTER_EOF` and no synonym close enough to collide in meaning or in any switch/lookup table keyed on the union. No other file in `src/` (searched: `adapter.ts`, `header.ts`, `scalars.ts`, `memo.ts`) defines or re-exports a `DiagnosticCode`-shaped union under a different name. **Decision: keep `RECORD_AFTER_EOF` as specified.** There is no name conflict with `types.ts` or elsewhere in the Source_Allowlist to justify renaming it.

## Build fingerprint impact

Per Requirement 8.1, `vite.config.ts` (`vite.config.ts:14-17`) hashes every file under `src/` (plus `fixtures/golden/cedar-street/`, `index.html`, and the config/package files) into the Build_Fingerprint. The three source edits in this spec (`src/formats/header.ts`, `src/formats/adapter.ts`, `src/formats/types.ts`, `src/formats/scalars.ts`) all fall under `src/`, so they change the Build_Fingerprint and therefore the `releaseId` basis for any new release. This hides the Proof page and the reviewed demo until **Codex** re-measures and updates `docs/proof/measured.json` — Kiro does not edit that file and does not claim a re-measurement, a passing test run, or a browser run (Requirement 8.2). The Requirement 4 documentation-only edits (`ARCHITECTURE.md`, `docs/proof/capabilities.md`, the one test comment in `tests/domain/report-setup.test.ts`) touch no file under `src/` and so do not change the Build_Fingerprint (Requirement 8.4).

Checks Codex runs after implementation, per Requirement 8.3:
`node node_modules/vitest/vitest.mjs run tests/formats/boundaries.test.ts tests/formats/capabilities.test.ts tests/formats/adapter.test.ts tests/domain/report-setup.test.ts`, `npm test`, `npm run typecheck`, `python tools/fixtures/check_answer_key.py`, `npm run fixtures:verify`.
