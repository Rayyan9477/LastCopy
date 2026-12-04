# Design: review-round-4

**Status.** Q1 was implemented and measured on build `1d8338d4`. Q6, Q12, Q13 and Q14 were verified on build `9a74a11e`.

## Overview

Five local changes. None adds a type, schema, digest input or dependency.

| Req | File | Change |
|---|---|---|
| R1 | `src/verify/decision-bindings.ts` | Three rule corrections in `validateSourceIssueCoverage` and the closure check |
| R2 | `src/domain/reconcile.ts` | One filter in `canOverrideRow` |
| R3 | `src/domain/review-limits.ts` | One conditional limit |
| R4 | `src/domain/review-base.ts` | Memo bytes join the `highBitUndeclared` test |
| R5 | `src/domain/decision-validation.ts`, `src/domain/review-actions.ts`, `src/persistence/journal.ts` | Two shared validators |

## The three verification layers

The design keeps three results apart for every change.

- **Writer_Fact.** The writer decides the label and issues. These changes make integrity agree with the writer. They never make the writer agree with integrity.
- **Standalone_Integrity.** Checks the bundle's own consistency. It cannot confirm a label. Where the bundle holds the evidence for a rule (a decision snapshot row, a recorded outcome), integrity may use it. Where it does not, integrity stays conservative and the gap is listed as a known limit.
- **Exact_Source_Replay.** Recomputes bytes from the originals through the shared release generator. This is the only layer that confirms a label.

A fix is correct only when a Genuine_Release passes all three and each named negative control still fails at the layer that rejected it before.

## R1: `src/verify/decision-bindings.ts`

### R1.1 Catalogue match rule

The old verifier counted candidates for the final exported alias target. The writer generates the match issue from the archived item code before applying the alias. The verifier now runs the existing match-issue coverage rules using the archived item from the active alias decision. An alias target duplicated in the catalogue can still have a valid resolved `ITEM_ALIAS` issue.

### R1.2 Deleted catalogue references

The writer's `unreferencedDeleted` checks every loan's archived item. The verifier now uses the same archived item for aliased loans when building the reference set. This avoids treating a deleted blank-branch row as referenced solely because it shares the alias target code. When the snapshot has no usable archived item, the verifier uses the exported code.

### R1.3 Evidence closure subject

For a shelf check, the verifier looks at the closure decision's own explicit item, then the archived item in that decision's snapshot, and finally the exported item if the snapshot has no usable item. A second decision can change the exported alias without changing the item that the closure needed to cite. The borrower-confirmation, check-date, result and return-date conditions stay in place.

The verifier reuses the snapshot rows already checked with the active decision. The regression tests exercise the writer, packed release integrity and exact-source replay with both synthetic memo profiles.


## R2: `src/domain/reconcile.ts`

Current `canOverrideRow`:

```
!!row && inScope(base, row) && !run.issues.some((issue) =>
  issue.role !== 'report' && issue.code !== 'ROW_OVERRIDE' && issue.state !== 'info'
  && issue.state !== 'retired' && issue.rows.includes(key))
```

New: add `&& issue.code !== 'MEMO_PAIRING_UNVERIFIED'` to the excluded codes. That is the whole fix.

Why it is safe:

- `MEMO_PAIRING_UNVERIFIED` already cannot be decided (`appendDecision` throws "This issue is unavailable for a decision."). Counting it as a blocker only traps the reviewer.
- A memo issue raised by a stale decision sits beside the stale source issue. That source issue is not `MEMO_PAIRING_UNVERIFIED`, so it keeps blocking (NC-Q6-OTHER).
- The override path in `appendDecision` builds the issue from `overrideSeed(row)`, so the unavailable-issue check applies to the seed, whose code is `ROW_OVERRIDE`.

What `validateDecision` still does:

- A recovery decision that cites the memo fails `decisionEvidence` with "Confirm the cited memo pairing first." (NC-Q6-MEMO-CITE). The reviewer cites a row or line.
- `ROW_OVERRIDE` accept rules are untouched (NC-Q6-ACCEPT-HIST, NC-Q6-FIRST-ACCEPT).

The notice refers to the active stale citation. It disappears after a replacement decision cites the physical row. The pairing remains unconfirmed, and the journal preserves the superseded decision. Existing label and disposition rules still apply.

`decision-form.tsx:53` always sends `override`, so no UI change is needed. Reaching this in the browser is unverified. A saved case keeps its confirmed pairing, so a plain reopen does not trigger it.

## R3: `src/domain/review-limits.ts`

`reviewLimits` receives `prepared`. Add one entry, placed after the memo-pairing limit so existing ordering is unchanged:

```
prepared.sources.some(({ mapping }) => mapping.role === 'catalogue' && !mapping.fields.branch)
  ? ['No catalogue branch column was mapped; every catalogue row is treated as in scope.'] : []
```

- The test uses the confirmed mapping, so a blank or null value in a mapped column is not an Unmapped_Branch (NC-Q12-MAPPED).
- Export, sheet and replay all call `reviewLimits`, so the sentence goes out through the one code path the tech steering file requires.
- Cedar Street: task 1 reads the golden mapping. If it maps a branch, the golden bytes are unchanged. If it does not, the golden release would change; the work stops and asks, because receipt and release match semantics are not to change without a task saying so.
- Releases made before this change by an earlier build already fail exact-build replay, so no old release gains a spurious mismatch from this sentence.

The mapping type's `fields.branch` access is assumed from `normalizeCatalogue`. Task 1 confirms the property path before editing.

## R4: `src/domain/review-base.ts`

In `physical`, the flag is:

```
codePage !== 'leave-undecoded' && declaredCodePage(input.header.codePageMark) !== codePage
  && row.fields.some((field) => field.type === 'C' && field.rawBytes.some((byte) => byte >= 128))
```

New: compute `risky = codePage !== 'leave-undecoded' && declaredCodePage(...) !== codePage`, then `highBitUndeclared: risky && (charHighBit || memoHighBit)` where `memoHighBit = !!memo && memo.bytes.some((byte) => byte >= 128)`.

- `memo` is already computed from `row.fields.find((field) => field.memo)?.memo` in the same function.
- The flag name and meaning stay. The verification sheet, sampling reasons and "Code-page risk" read it unchanged.
- The `addressable` guard on `memoText` is separate and untouched.

Task 1 runs the golden Cedar Street sample under both profiles to confirm no sample row changes. A change there stops the work.

This extends `review-round-3` R10.1. That spec is unedited here, so a reader sees both: R10.1 for character fields, this spec R4.1 for memo bytes.

## R5: shared evidence and policy validation

New pure exports in `src/domain/decision-validation.ts`, next to `validateDecisionRecordFields`:

```
export function validateEvidenceRecordFields(record: EvidenceFields): void
export function validatePolicyRecordFields(record: PolicyFields): void
```

Both throw `Error` with the existing text style: `Reviewer is required and must be within 100 characters.`, `Observation is required and must be within 1000 characters.`, `Evidence subject is required and must be within 100 characters.`, `Enter the date the evidence was checked.`, `Choose a valid evidence result.`, and `Use a valid issue date on or before the observation.`

Evidence validator:

- `actor`, `note` and `subject` are non-blank text within their limits, matching `required(...)` in `review-actions.ts`.
- `checkedOn` passes `validDate`.
- The `kind`/`result` pair is `shelf-check` with `present` or `absent`, or `borrower-confirmation` with `confirmed-out` or `confirmed-returned`.
- `confirmedItem`, when defined, is non-blank. `confirmedIssueDate`, when defined, passes `validDate` and is `<= checkedOn`. These two stay borrower-confirmation fields.
- `independence` equals `system-independent`.

Policy validator: `kind === 'exclude-unreferenced-deleted'`, `actor` non-blank within 100, `rationale` non-blank within 1,000.

Call sites:

- `appendEvidence` keeps the base-dependent checks (subject exists in scope, `confirmedItem` is a catalogue item). It builds its `payload` as now and calls `validateEvidenceRecordFields(payload)` before computing the ID. The order of checks may change what error appears first; task 1 compares messages with the existing tests and keeps them.
- `appendPolicy` calls `validatePolicyRecordFields(values)`.
- `readJournal` replaces the inline `hasFields(...)`, `validDate` and enum tests on evidence and the `hasFields(item, ['actor','rationale'])` test on policy with calls to the shared validators, wrapped so a validator `Error` becomes the existing `Invalid independent evidence record.` or `Invalid exclusion policy record.` message. The ID and duplicate checks stay as they are.

The writer already trims before it validates, so a stored record is trimmed and passes the reader's check. Digest inputs are the payload as stored, so no ID changes.

Subject existence: the reader has no base. The design does not add one. If task 1 finds a bundle-side check that rejects no Genuine_Release (for example, requiring a cited evidence subject to appear among the bundle's rows), it may add it as a separate task step with its own control. Otherwise the limit is recorded.

## Testing

Planned test files (none exists yet):

- `tests/domain/review-round-4.test.ts`: R2 to R5 examples, each named control above, in Both_Profiles. Archive inputs follow `review-round-3`: `adaptDbf` over Cedar Street originals in memory, with mapping, header mark or `ReviewBase` row edits. Fixture bytes stay unchanged.
- `tests/domain/release.test.ts`: add the Q1 cases FP-1, FP-2 and FP-3 as writer, integrity and replay checks, and the NC-Q1 controls. Existing cases stay.
- Property tests with fast-check 4 in `review-round-4.test.ts`:
  - **Writer/reader agreement.** For generated evidence and policy drafts, the writer accepts a record exactly when `readJournal` accepts the resulting journal, over the fields both can see. The R13 check on decisions used 3,000 drafts, and this one uses a similar count that task 1 sets.
  - **Limit independence.** For a generated catalogue mapping with or without a branch field, the limit is present exactly when the field is missing, and disposition and issues are equal with and without it.
  - **Memo flag monotonicity.** Adding a high-bit byte to memo bytes never clears `highBitUndeclared`.

Each test is first run against the preceding source and expected to fail for the stated behavior, as `review-round-3` did. These steps are planned; no test result exists.

## Risks and stop conditions

- Every change under `src/` changes the build fingerprint. The Proof page, `?demo=reviewed`, NVDA and browser runs and the narrated video need a Codex re-measure. Kiro does not edit `docs/proof/measured.json` or `reviewed-case.json`.
- A change to Cedar Street golden bytes, a sample row, a schema string or a digest input stops the work. The user decides.
- R1.1 trades integrity precision for acceptance of genuine releases. Replay keeps the precision.
- The R1.2 and R1.3 fixes read the raw item from decision snapshots. A snapshot without the item falls back to the stricter rule, so some Genuine_Releases of that shape could still be rejected. Task 1 checks whether any genuine fixture release has one.
- The e2e suites overwrite `test-results/` evidence and are not run by this work.
- The independent check belongs to a different tool. The review names Codex.
