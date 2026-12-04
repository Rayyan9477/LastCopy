# Implementation Plan: review-round-4

**Status.** The three Q1 compatibility cases are implemented and measured. Q6, Q12, Q13 and Q14 are implemented. [Q1 verification](../../../docs/proof/gates/lc-07-dec4-genuine-release.md) · [Follow-up verification](../../../docs/proof/gates/lc-07-dec4-memo-recovery.md)

The spec files were written before any source edit for this work. The owner authorized Q1 and the remaining review fixes in separate turns. Only completed steps are checked below.

## Tasks

- [ ] 1. Read before editing (no edits)
  - [x] 1.1 Read `decision-bindings.ts`, `decision-dependencies.ts` (snapshot rows), `records.ts` and `tests/domain/release.test.ts`. Confirm the snapshot row carries `item` for the loan, and which decision holds it when several touch the loan (R1.2, R1.3)
  - [x] 1.2 Read `reconcile.ts`, `review-actions.ts`, `decision-validation.ts`, `journal.ts`, `review-limits.ts` and `review-base.ts`, plus their callers and tests
  - [ ] 1.3 Confirm the Cedar Street golden catalogue mapping names a branch (R3.5) and that no golden sample row has memo-only high-bit bytes (R4.7). If either is false, stop and ask
  - [x] 1.4 Check `git status` for work in progress in these files before touching them
- [ ] 2. Write failing tests first
  - [x] 2.1 Q1 positive: FP-1, FP-2 and FP-3 in Both_Profiles, each asserting Writer_Fact label, Standalone_Integrity pass and Exact_Source_Replay match (R1.1 to R1.3)
  - [ ] 2.2 Q1 negative controls: NC-Q1-OMITTED, NC-Q1-REFERENCED, NC-Q1-UNRELATED, NC-Q1-ABSENT, NC-Q1-EARLY
  - [x] 2.3 Q6 positive in Both_Profiles: hold with memo citation, unpair, re-decide, supersede and resolve. Record the observed label and row disposition after recovery (R2.4)
  - [x] 2.4 Q6 negative controls: NC-Q6-OTHER, NC-Q6-MEMO-CITE, NC-Q6-ACCEPT-HIST, NC-Q6-FIRST-ACCEPT
  - [x] 2.5 Q12: limit present for an unmapped branch, absent for a mapped one (NC-Q12-MAPPED), identical dispositions and issues either way, both profiles
  - [x] 2.6 Q13: memo-only high-bit flagged under a differing decoder, not flagged under NC-Q13-MATCH and NC-Q13-UNDECODED, both profiles
  - [x] 2.7 Q14: NC-Q14-ACTOR, NC-Q14-NOTE, NC-Q14-DATE, a policy with a blank actor, and a positive read of current Genuine_Release journals
  - [ ] 2.8 Property tests: writer/reader agreement for evidence and policy, limit independence, memo flag monotonicity
  - [ ] 2.9 Run the new tests against the unchanged source and confirm each fails for the stated behavior, apart from the negative controls that must already pass
- [x] 3. Implement R5 (Q14) in `decision-validation.ts`, `review-actions.ts` and `journal.ts`
  - [x] 3.1 Add `validateEvidenceRecordFields` and `validatePolicyRecordFields`
  - [x] 3.2 Use them in `appendEvidence`, `appendPolicy` and `readJournal`. Keep the base-dependent checks in the writer and the existing error text
- [x] 4. Implement R2 (Q6) in `reconcile.ts`: ignore `MEMO_PAIRING_UNVERIFIED` in `canOverrideRow`
- [x] 5. Implement R3 (Q12) in `review-limits.ts`: unmapped-branch limit
- [x] 6. Implement R4 (Q13) in `review-base.ts`: memo bytes in `highBitUndeclared`
- [ ] 7. Implement R1 (Q1) in `decision-bindings.ts`
  - [x] 7.1 Check match-issue coverage against the archived item for an active alias
  - [x] 7.2 Build `referencedCodes` from the raw loan item in decision snapshots
  - [x] 7.3 Check shelf evidence against the closure decision item or its archived item
  - [ ] 7.4 Rebuild equivalents of the review's `probe-b-bypass`, `probe-k-forge` and `probe-e-candidate` sets in `tests/domain/` and confirm detection does not drop (R1.5)
- [ ] 8. Validate
  - [x] 8.1 Run the targeted memo, report and follow-up tests and the full suite
  - [x] 8.2 `npm run typecheck`
  - [x] 8.3 `npm run fixtures:verify` and `python tools/fixtures/check_answer_key.py`, confirming the answer key is unchanged
  - [ ] 8.4 Confirm the Cedar Street golden release, receipt and reviewed case bytes are unchanged apart from the build fingerprint
- [ ] 9. Independent verification by a different tool (Codex per the review)
  - [ ] 9.1 Re-run 8.1 to 8.4 and the forgery probes
  - [x] 9.2 Re-measure the proof and reviewed case and re-run both browser suites. The follow-up NVDA run passed all 14 speech checkpoints. The video was outside this pass.
- [x] 10. Log the Q1 session in `docs/proof/build-log.md`

## Notes

- Dependencies: tasks 3 to 7 follow task 2. Task 7 comes last because R1 is the largest change and the only one in `src/verify/`. Task 9 needs tasks 3 to 8 done.
- Owners from the review: Codex takes Q1. Kiro takes Q6, Q12, Q13 and Q14. Hand task 7 to Codex or confirm with the user before Kiro edits `src/verify/`.
- Hooks: this spec has no hook run. Record any real hook execution only when it is observed.
- Not run by this plan: the e2e suites (`test:release`, `test:polish`) unless a task says so. They overwrite evidence.
- No commit, push, deploy, publication or account action without the user's go-ahead in that session.
- Q4, Q5 and Q18 received additional verifier checks in this pass. [Known limits](../../../docs/proof/open-issues.md) records the conclusions that still require original-file replay.
