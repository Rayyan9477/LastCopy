# Design: review-round-3

## Overview

Both changes are local to row construction in `createReviewBase` and issue seeding in `review-rules.ts`. No type, schema or digest changes. `ReviewRow.highBitUndeclared` keeps its name and meaning "high-bit text with no matching declared page", now including a mismatch.

## R9: `src/domain/review-base.ts`

`normalizeCatalogue` returns `item.branch === undefined` only when the mapping has no branch field. The catalogue row builder now computes:

- `branchGap = !!item.branch && !item.branch.value`. An unmapped branch is never a gap.
- `missing` contains `branch` only when `branchGap`.
- `catalogueBranchMissing` is true only when `branchGap` and the state is `blank` or `null`. Malformed and unknown states stay in `missing` without the flag, so they remain distinct and unexempt.

The previous code set `catalogueBranchMissing` and `missing` for an unmapped branch too, which raised `VALUE_UNKNOWN` on every catalogue row.

## R9: `src/domain/review-rules.ts`

- `branchOnlyGap(row)`: catalogue role, `catalogueBranchMissing`, and `missing` equal to `['branch']`.
- `unreferencedDeleted` accepts `!row.missing.length || branchOnlyGap(row)`. All other conditions (in scope, deleted, has item, no beyond-declared, unreferenced by any loan alias) are unchanged.
- `sourceIssues` computes `policyRows = unreferencedDeleted(base)` once. For a row that is a Branch_Only_Gap and in `policyRows`, it suppresses the `VALUE_UNKNOWN` seed and appends "Its catalogue branch is blank." to the `DELETED_ROW` description. The issue identity digest uses code, role and subject, so identities do not change. Without the suppression, an excluded row would still leave an open `VALUE_UNKNOWN` issue and cap the label at "Reviewed with holds".

Live rows, referenced deleted rows and rows with other gaps keep `VALUE_UNKNOWN`. `decision-validation.ts` already lets a reviewer accept a live row with `catalogueBranchMissing`; it is not touched.

## R10: `src/domain/review-base.ts`

`highBitUndeclared` becomes:

```
codePage !== 'leave-undecoded'
  && declaredCodePage(header.codePageMark) !== codePage
  && row has a C field with a byte >= 0x80
```

`declaredCodePage` returns undefined for absent and unsupported marks, so those always differ from a confirmed decoder. A matching declared page clears the flag. The previous test treated any supported mark as safe, even when the reviewer confirmed another decoder.

Cedar Street effect: Profile A (mark 0x00) keeps its flags. Profile B (mark 0x03, `windows-1252`) keeps its existing behavior and remains unflagged.

## Testing

`tests/domain/review-followup.test.ts` adds example tests. Archive inputs are built by running `adaptDbf` over the Cedar Street Profile A originals in memory, overriding only `header.codePageMark`, and re-running `createReviewBase` with a changed mapping. Blank-branch rows are synthetic edits of `ReviewBase` rows, matching the existing tests, because no fixture holds a blank mapped branch and fixture bytes stay unchanged.

## Risks

- The measured Profile B case used the page declared by the archive and retained its sample.
- Changes under `src/` change the build fingerprint; `docs/proof/measured.json` needs a Codex re-measure. Kiro does not edit it.
