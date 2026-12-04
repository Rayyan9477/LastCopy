# Requirements: review-round-3

## Introduction

Two domain follow-ups from the third review round. R9 separates an unmapped catalogue branch from a blank mapped one. R10 widens the code-page risk signal to every case where the confirmed decoder is not the page the file header declares. Scope is `src/domain/review-base.ts` and `src/domain/review-rules.ts`. Parsers, fixtures, the answer key, decision validation and the release format are out of scope.

## Glossary

- **Unmapped_Branch**: the confirmed catalogue mapping has no `branch` field.
- **Blank_Branch**: the catalogue mapping names a branch field and the row's value state is `blank` or `null`.
- **Branch_Only_Gap**: a catalogue row whose only entry in `missing` is `branch` and which carries `catalogueBranchMissing`.
- **Confirmed_Decoder**: the `codePage` in the confirmed mapping for the table.
- **Declared_Page**: `declaredCodePage(header.codePageMark)`, or undefined for an absent (0x00) or unsupported mark.

## Requirements

### R9. Catalogue branch states

1. WHEN the catalogue mapping is an Unmapped_Branch, THE review base SHALL NOT add `branch` to a catalogue row's `missing` and SHALL NOT set `catalogueBranchMissing`, so no `VALUE_UNKNOWN` issue names a branch.
2. WHEN a mapped branch value is blank or null, THE review base SHALL keep `branch` in `missing` and set `catalogueBranchMissing`.
3. WHEN a mapped branch value is malformed or unknown, THE review base SHALL keep `branch` in `missing` and SHALL NOT set `catalogueBranchMissing`.
4. WHEN a deleted, in-scope, unreferenced catalogue row has a Branch_Only_Gap, THE row SHALL be eligible for the exclusion policy, and its blank branch SHALL be carried by its `DELETED_ROW` issue instead of a separate `VALUE_UNKNOWN` issue.
5. WHEN a catalogue row has a Branch_Only_Gap and is live, referenced, beyond the declared count or out of scope for the policy, THE row SHALL keep its `VALUE_UNKNOWN` issue and SHALL NOT become policy-eligible.
6. WHEN a row has any other missing value, with or without a branch gap, THE row SHALL NOT become policy-eligible.
7. THE change SHALL keep source evidence: `missing`, `catalogueBranchMissing` and raw bytes on the row stay as read.

### R10. Code-page risk

1. WHEN the Confirmed_Decoder is not `leave-undecoded` and differs from the Declared_Page, THE review base SHALL set `highBitUndeclared` on each row with a character field holding a byte of 0x80 or above.
2. WHEN the mark is absent or unsupported, THE Declared_Page SHALL count as different from every Confirmed_Decoder.
3. WHEN the Confirmed_Decoder equals the Declared_Page, THE row SHALL NOT be flagged.
4. WHEN the table is `leave-undecoded`, THE row SHALL NOT be flagged, whatever the mark.
5. The existing sampling reasons and verification-sheet "Code-page risk" reason SHALL keep working from `highBitUndeclared` unchanged.

### Constraints

1. Operator choices and the Cedar Street L-1020 hold SHALL remain held. No requirement above changes a hold.
2. No fixture bytes, `expected*.json`, schema strings, digest inputs or dependencies change.
3. Only `src/domain/review-base.ts`, `src/domain/review-rules.ts`, `tests/domain/review-followup.test.ts` and the three files in this spec are edited by this work.
