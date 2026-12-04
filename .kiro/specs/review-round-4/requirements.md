# Requirements: review-round-4

**Status.** Kiro wrote this spec before source work. Q1 is implemented and measured on build `1d8338d4`. Q6, Q12, Q13 and Q14 are implemented and measured on build `9a74a11e`.

## Introduction

Five findings from the round-four review on build `296571bf`. The owner authorized Q1 for the current pass. Every requirement changes a fingerprint input and requires fresh evidence.

| ID | Finding | Area |
|---|---|---|
| Q1 | Integrity rejects three kinds of genuine release | `src/verify/decision-bindings.ts` |
| Q6 | A stale memo override cannot be re-decided | `src/domain/reconcile.ts` |
| Q12 | An unmapped catalogue branch is not disclosed | `src/domain/review-limits.ts` |
| Q13 | Memo-only high-bit text is not flagged as a code-page risk | `src/domain/review-base.ts` |
| Q14 | Evidence and policy records are validated differently on write and read | `src/domain/decision-validation.ts`, `review-actions.ts`, `src/persistence/journal.ts` |

Out of scope: Q4, Q5, Q7 to Q11, Q15 to Q21, `reviewRulesVersion`, schema strings, digest inputs, fixture bytes and every `expected*.json`.

## Glossary

- **Writer_Fact**: what the release writer produced for a case: the label, issues, journal and files. A Writer_Fact is the reference for a genuine release.
- **Standalone_Integrity**: `verifyRelease` or `verifyReleaseFiles` on the release bundle alone, with no original files.
- **Exact_Source_Replay**: `replayRelease` with the original archive files, which recomputes the release from the sources and compares bytes.
- **Genuine_Release**: a release produced by the current writer from a valid case. The label it carries is its Writer_Fact.
- **Both_Profiles**: Profile A (dBASE III with DBT) and Profile B (Visual FoxPro with FPT) Cedar Street originals.
- **Raw_Item**: the loan's item code as read from the source row, before any alias decision. A decision's `dependencySnapshot` row carries it as `item`.
- **Effective_Item**: the item code exported on a loan record after a reviewed alias.
- **Unmapped_Branch**: the confirmed catalogue mapping has no `branch` field.

## Verification layers

Each requirement states its expected result at three separate layers. A pass at one layer says nothing about the others.

1. **Writer_Fact**: what the writer produces, including the label.
2. **Standalone_Integrity**: whether the bundle verifies alone. Integrity binds structure and internal consistency. It does not confirm a label, and it cannot see the originals.
3. **Exact_Source_Replay**: whether the original files reproduce the release bytes. Only this layer confirms the label.

## Requirements

### R1. Genuine releases pass integrity (Q1)

For each case, a Genuine_Release with a label of "Reviewed with holds" SHALL pass Standalone_Integrity and Exact_Source_Replay in Both_Profiles.

1. **R1.1 (Q1a, duplicated alias target).** WHEN an alias target code has more than one live catalogue row and a loan is aliased to one of them through a resolved `ITEM_ALIAS` decision, THE integrity check SHALL evaluate match-issue coverage from the archived loan item and accept the resolved `ITEM_ALIAS` regardless of the alias target candidate count.
   - Writer_Fact: label "Reviewed with holds".
   - Standalone_Integrity: passes. The round 3 verifier passed this release, so the current rejection is a regression.
   - Exact_Source_Replay: matches.
2. **R1.2 (Q1b, deleted blank-branch row sharing the alias target code).** WHEN a deleted catalogue row has a blank branch and shares the normalized code of an alias target, THE integrity check SHALL decide whether that row is referenced from each loan's Raw_Item, taken from the loan's decision snapshot row, and SHALL NOT decide it from Effective_Item.
   - Writer_Fact: the writer's policy test uses the raw loan item, so the row is policy-covered or not on that basis.
   - Standalone_Integrity: passes when the writer covered the blank branch through `DELETED_ROW`, and still requires `VALUE_UNKNOWN` when the row is referenced.
   - Exact_Source_Replay: matches.
3. **R1.3 (Q1c, evidence closure on an aliased loan).** WHEN a loan is closed by shelf-check evidence and its Effective_Item differs from its Raw_Item, THE integrity check SHALL match the shelf-check subject to the closure outcome's explicit `item` when supplied, otherwise to the Raw_Item from that closure decision's snapshot row. It can fall back to the exported item when the snapshot has no usable item.
   - Writer_Fact: the writer requires `outcome.item ?? row.item`, the raw item.
   - Standalone_Integrity: passes.
   - Exact_Source_Replay: matches.
   - This case already fails on the round 3 checkpoint. It is a pre-existing defect, not a regression.
4. **R1.4 (negative controls).** THE integrity check SHALL keep rejecting each named case in the Negative controls section below.
5. **R1.5 (no weaker detection).** The forgery detection rates of the review's `probe-b-bypass`, `probe-k-forge` and `probe-e-candidate` sets SHALL NOT drop. Those probes live outside the repository, so the plan rebuilds equivalent cases inside `tests/domain/`.

### R2. Recover stale memo overrides (Q6)

1. **R2.1** WHEN a row override cited a memo, the pairing is no longer confirmed, and the row has no other open, held or stale source issue, THE `canOverrideRow` check SHALL allow a new `ROW_OVERRIDE` decision for the row.
2. **R2.2** `canOverrideRow` SHALL ignore an issue whose code is `MEMO_PAIRING_UNVERIFIED` and SHALL keep counting every other non-report issue that is not `ROW_OVERRIDE`, `info` or `retired`. A stale `VALUE_UNKNOWN`, `DELETED_ROW`, `DUPLICATE_LOAN_ID` or any other source issue SHALL still block the override.
3. **R2.3** THE recovery decision SHALL NOT cite a memo while the pairing is unconfirmed. `validateDecision` SHALL keep rejecting a memo citation with "Confirm the cited memo pairing first."
4. **R2.4** While the active decision still cites an unpaired memo, its `MEMO_PAIRING_UNVERIFIED` notice SHALL stay visible and unavailable for an independent decision. Replacing that citation removes the notice without confirming pairing. A reviewer can retain the override or restore the source disposition through the existing rules. Other holds remain in force.
5. **R2.5** The accept-historical, closure-by-evidence and first-ever accept override rules in `validateDecision` SHALL be unchanged.
6. Positive control (both profiles): confirm pairing, hold loans:7 citing its memo, reconcile on an unpaired basis. The `ROW_OVERRIDE` issue goes stale and the new override is accepted, supersedes the old one, and resolves the stale issue.
7. Writer_Fact and Standalone_Integrity: a release written after recovery follows the existing journal and supersession rules and passes. Exact_Source_Replay matches. Releases made before this change are not affected.

### R3. Unmapped branch disclosure (Q12)

1. **R3.1** WHEN the confirmed catalogue mapping has no `branch` field, THE release limits SHALL include: "No catalogue branch column was mapped; every catalogue row is treated as in scope."
2. **R3.2** WHEN the catalogue mapping names a branch field, THE limits SHALL NOT include that sentence, whatever the row values are. A blank or null mapped branch keeps its existing `VALUE_UNKNOWN` or policy handling.
3. **R3.3** THE limit SHALL appear once per release and SHALL NOT alter any row disposition, issue, decision or label.
4. **R3.4** The limit text SHALL flow through the same shared generator for export, the verification sheet and replay, so exact-byte replay recomputes it. No second writer SHALL exist.
5. **R3.5** The Cedar Street golden release, which maps a catalogue branch (to be confirmed in task 1), SHALL stay byte-identical.
6. Writer_Fact: the manifest limits, the handoff and the sheet carry the text. Standalone_Integrity: unchanged, because integrity does not bind limit text (Q5, deferred). Exact_Source_Replay: matches a release made by the same build. A release made without the sentence by an earlier build is already refused by build mismatch.
7. Positive control (both profiles): an unmapped-branch variant carries the limit and L-1005 on an EAST row is accepted as the review's case 4 describes.

### R4. Memo code-page risk (Q13)

1. **R4.1** WHEN the confirmed decoder is not `leave-undecoded`, differs from the declared page, and the row's memo bytes hold a byte of 0x80 or above, THE review base SHALL set `highBitUndeclared` on that row, as it does for a character field.
2. **R4.2** WHEN the decoder equals the declared page, or the table is `leave-undecoded`, THE row SHALL NOT be flagged for memo bytes either.
3. **R4.3** A row with no memo, or with memo bytes under 0x80, SHALL be flagged by its character fields exactly as before.
4. **R4.4** THE existing sampling reasons and the "Code-page risk" reason SHALL keep working from `highBitUndeclared` unchanged. No new flag name is introduced.
5. This requirement extends `review-round-3` R10.1 ("a character field") to also cover memo bytes. That spec is not edited here.
6. Writer_Fact: a flagged row appears in the sample with "Code-page risk". Standalone_Integrity: the sheet is recomputed from the rows and flags only through existing rules. Exact_Source_Replay: matches.
7. Positive control: "Battery" with 0xE9 only in a memo is flagged under a confirmed cp850 or windows-1252 decoder against an absent mark, in both profiles. The Cedar Street sample of the golden release SHALL NOT change (to be confirmed in task 1).

### R5. Shared evidence and policy validation (Q14)

1. **R5.1** THE evidence record fields SHALL be validated by one shared function used by both `appendEvidence` and `readJournal`. It SHALL check:
   - `actor` is non-blank and at most 100 characters;
   - `note` is non-blank and at most 1,000 characters;
   - `subject` is non-blank and at most 100 characters;
   - `checkedOn` is a valid date;
   - `kind` and `result` are a permitted pair;
   - `confirmedItem`, when present, is non-blank;
   - `confirmedIssueDate`, when present, is a valid date and is not after `checkedOn`;
   - `independence` is `system-independent`.
2. **R5.2** THE policy record fields SHALL be validated by one shared function used by both `appendPolicy` and `readJournal`. It SHALL check `kind`, a non-blank `actor` of at most 100 characters, and a non-blank `rationale` of at most 1,000 characters.
3. **R5.3** THE writer SHALL keep checks that need the case base, such as "Use an item code or loan ID from this case", in `appendEvidence`. THE reader has no base, so a subject that names nothing in the case is not rejected by `readJournal`. This remains a documented limit unless task 1 finds a bundle-side place for it. Any added check SHALL reject no Genuine_Release.
4. **R5.4** THE shared functions SHALL be pure and SHALL keep the existing error text where the writer already produced it.
5. **R5.5** Every journal written by the current writer SHALL still be read. Records already stored are trimmed, so a check on trimmed text SHALL NOT reject them.
6. **R5.6** No evidence or policy ID, digest input, key order or schema string changes.
7. Positive control (both profiles): the existing Cedar Street journals, including shelf-check and borrower-confirmation evidence and the exclusion policy, read and replay unchanged.

## Negative controls

Each control has a name that a test SHALL carry in its title.

| Name | Case | Expected result |
|---|---|---|
| NC-Q1-OMITTED | A release whose aliased or duplicated loan has had its match issue (`ITEM_ALIAS` and `ORPHAN_LOAN`) removed | Integrity rejects: "omits an unresolved catalogue match issue." |
| NC-Q1-REFERENCED | A deleted blank-branch row whose code is referenced by a loan's Raw_Item, with its `VALUE_UNKNOWN` issue removed | Integrity rejects: "omits a required VALUE_UNKNOWN issue." |
| NC-Q1-UNRELATED | An evidence closure citing a shelf check on an item that is none of explicit, raw or effective | Integrity rejects: "administrative closure lacks relevant independent evidence." |
| NC-Q1-ABSENT | An evidence closure citing a shelf check whose result is `absent` | Integrity rejects, same message |
| NC-Q1-EARLY | An evidence closure whose evidence `checkedOn` is before the loan's issue date | Integrity rejects, same message |
| NC-Q6-OTHER | A memo override on a row that also has a stale or open non-memo source issue | `canOverrideRow` is false and `appendDecision` throws "Resolve this row through its existing issues before changing its disposition." |
| NC-Q6-MEMO-CITE | A recovery decision that cites the unconfirmed memo | `validateDecision` throws "Confirm the cited memo pairing first." |
| NC-Q6-ACCEPT-HIST | An accept-historical or closure-by-evidence override on an open row | Still rejected with the existing override messages |
| NC-Q6-FIRST-ACCEPT | A first-ever accept override | Still rejected: "Return an existing hold or exclusion to the source-derived disposition." |
| NC-Q12-MAPPED | A catalogue with a mapped branch | No unmapped-branch limit |
| NC-Q13-MATCH | Memo high-bit bytes with decoder equal to the declared page | Not flagged |
| NC-Q13-UNDECODED | Memo high-bit bytes under `leave-undecoded` | Not flagged |
| NC-Q14-ACTOR | Evidence with a 5,000-character actor, and a policy with a one-space actor | The reader rejects both |
| NC-Q14-NOTE | Evidence with a one-space note | The reader rejects |
| NC-Q14-DATE | Evidence with `confirmedIssueDate` after `checkedOn` | The reader rejects |
| NC-Q14-READER-UNCHANGED | A decision with an unknown code or an invalid supersession chain | `readJournal` still rejects (unchanged) |

## Constraints

1. Cedar Street L-1020 and every operator-chosen hold SHALL remain held. No requirement above changes a hold.
2. No fixture bytes, `expected*.json`, schema strings (including `lastcopy.replay-receipt/1`), key orders or digest inputs change. If a fix needs one, the work stops and asks.
3. `reviewRulesVersion` stays `lc-review-v1`.
4. Release outputs stay compared as bytes through the shared release generator.
5. Only the files named in `design.md`, the tests it lists and the three spec files are edited.
6. Changes under `src/` change the build fingerprint. Codex re-measures `docs/proof/measured.json` and the reviewed case. Kiro does not edit them or claim a re-measurement.
7. Security tests use synthetic in-memory values. No crafted exploit files, loaders or payload recipes are added.
