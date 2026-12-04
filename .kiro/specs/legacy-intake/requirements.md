# Requirements Document

## Introduction

Three intake defects from `review/2026-12-02-judge-review.md` (C4, C6, C7, unpublished local review). Each one silently drops or wrongly blocks evidence from a legacy archive. Scope: `src/evidence/{report,pdf-text}.ts`, `src/formats/{adapter,memo,types}.ts`, `tests/formats/boundaries.test.ts`, `tests/domain/report-setup.test.ts`. The answer key and fixtures are not changed. Existing releases, receipts and unrotated-page results keep their current values.

## Requirements

### Requirement 1: Rotated report pages (C4)

**User Story:** As a custodian, I want a landscape or scanned printout to yield its control lines, so that a rotated page does not silently produce nothing.

1. WHEN a PDF page carries `/Rotate` 90, 180 or 270, THE report reader SHALL group text into rows in the page's unrotated reading order (top to bottom, then left to right).
2. THE reader SHALL map all four corners of each row's normalized box from the unrotated viewport to the displayed viewport, and SHALL store the minimum and maximum of the mapped corners as the evidence region.
3. WHEN a page has no rotation, THE reader SHALL compute the same cell coordinates, row grouping and regions as before this change.
4. WHEN a page has readable text items and zero placed rows, THE reader SHALL set a notice that names the page numbers and tells the operator to select regions and key the control lines.
5. THE reader SHALL keep its page, item and character limits, abort on cancellation, and produce no proposal from text it did not place. A text-layer limit still clears all rows and sets its own notice.

### Requirement 2: NUL-filled memo pointer (C6)

1. WHEN a dBASE III memo pointer field is exactly 10 bytes and every byte is 0x00, THE adapter SHALL read the field as `blank` and SHALL NOT diagnose it or change the memo pairing.
2. WHEN a pointer mixes NUL with any other byte, or is not decimal ASCII, THE adapter SHALL keep `malformed`, `VALUE_MALFORMED` and `inconsistent` pairing.
3. THE adapter SHALL leave Visual FoxPro pointer behavior unchanged.

### Requirement 3: Memo payload cap (C7)

1. THE memo reader SHALL keep the payload and search cap (`maxMemoBytes`, default 64 KiB).
2. WHEN a DBT scan reaches the cap, finds no terminator and more source bytes remain unsearched, THE reader SHALL return a `limited` result. It SHALL NOT call the memo valid or malformed.
3. WHEN a DBT scan has searched every available byte and found no terminator, THE reader SHALL return `MEMO_TERMINATOR_ABSENT` (malformed).
4. WHEN a DBT terminator lies at or before the cap, including the byte immediately after the cap payload, THE reader SHALL read the memo as before.
5. THE FPT reader SHALL validate block position, block type and that the declared payload lies within the available bytes before it classifies a payload larger than the cap as `limited`. A truncated or wrong-type block stays `MEMO_BLOCK_INVALID`.
6. WHEN a memo is `limited`, THE adapter SHALL keep the raw pointer bytes, set a distinct field state `memo-limited` and a distinct diagnostic `MEMO_PAYLOAD_LIMITED` at the pointer field, and SHALL NOT attach payload bytes, a memo locator or a citation.
7. A `limited` memo SHALL NOT change pairing to `inconsistent`. Another row with a known corrupt memo status SHALL still do so.
8. THE reader SHALL NOT read or copy bytes beyond the existing search bounds.

### Requirement 4: Evidence

1. Each behavior above SHALL have a test in the owned test files, run by the user or Codex. This spec records no run.
