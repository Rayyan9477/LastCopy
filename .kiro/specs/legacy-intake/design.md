# Design Document

## Overview

Small, local changes to three modules. No schema, digest or release-format change.

## C4: `pdf-text.ts`, `report.ts`

`groupPageText(items, display, page, base = display)`.

- Cell positions, row grouping (2-unit baseline tolerance) and the normalized box are computed in `base`, the viewport with `rotation: 0`. When `base === display` the code path is the original one.
- When they differ, the four normalized corners are scaled to `base` pixels, converted with `base.convertToPdfPoint`, then with `display.convertToViewportPoint`. The region is the min/max of the four results over display width and height, clamped to 0..1 as before.
- `readableTextItems(items)` counts items with non-blank `str`. `unplacedPagesNotice(pages)` builds the notice text.
- `report.ts` requests `getViewport({ scale: 1, rotation: 0 })` only when `page.rotate % 360 !== 0`. After grouping, a page with readable items and no rows is recorded; if no limit notice is set, the notice names those pages. Limits, abort handling and the `lines.length = 0` reset on a limit are unchanged.

## C6 and C7: `memo.ts`, `adapter.ts`, `types.ts`

`MemoResult` gains `{ status: 'limited'; code: 'MEMO_PAYLOAD_LIMITED'; detail }`, with no `byteStart` and no bytes.

DBT: `searchEnd = min(scanLimit, byteStart + cap + 1)`. No terminator found: `searchEnd < scanLimit` gives `limited`; otherwise `MEMO_TERMINATOR_ABSENT`. The scan never exceeds the old bound.

FPT: the order is pointer range, header room, type, payload containment in `availableEnd`, then `payloadLength > cap` gives `limited`.

Adapter: a DBT pointer field of length 10 with all bytes 0x00 is `blank`. A `limited` result produces state `memo-limited`, `diagnosticCodes: ['MEMO_PAYLOAD_LIMITED']`, a diagnostic located on the pointer field's own bytes, and leaves `result.memo.pairing` untouched. Types: `ValueState += 'memo-limited'`, `DiagnosticCode += 'MEMO_PAYLOAD_LIMITED'`.

## Risks

- New union members can break exhaustive `switch` or `Record<DiagnosticCode, …>` consumers outside the owned files (UI, persistence). Not checked in this task; Codex must typecheck and add handling.
- Any `src/` change invalidates the build fingerprint and the measured proof until Codex re-measures.
- The old boundary test "recognizes a DBT terminator immediately after the configured payload cap" encoded cap-hit as malformed; it now expects `limited`.
