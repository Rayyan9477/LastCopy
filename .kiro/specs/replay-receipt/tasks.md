# Implementation Plan: Replay Receipt

## Overview

TypeScript with Vitest and Playwright. The receipt builder lives in `src/verify/receipt.ts`, `replayRelease` produces the receipt on the full-match path, and `VerifyWorkspace` holds it in its single replay success state. Kiro wrote domain tests in `tests/domain/release.test.ts`. Codex extended the existing release, local-case and keyboard browser suites.

Kiro completed items 1 through 3. Codex ran the independent checks and recorded the outcomes. [Verification gate](../../../docs/proof/gates/lc-07-replay-receipt.md)

## Tasks

- [x] 1. Implement the receipt builder and replay integration
  - [x] 1.1 Create `src/verify/receipt.ts` with `receiptSchema`, `ReplayReceipt`, `MatchedReplay`, `buildReceipt` and `receiptFileName`
    - Builds from the replay's own records, one linear pass for held-row next actions, code-unit sorting, `jsonBytes` encoding
    - Throws when the business digest, decision-set digest or label differs from the manifest
    - _Requirements: 2.1 to 2.15, 3.1 to 3.4, 4.1 to 4.4, 5.1 to 5.5, 7.3, 8.3, 8.4_
  - [x] 1.2 Edit `src/verify/replay.ts`: `recompute` also returns its records; `replayRelease` returns `receipt` after its existing build, digest, decision-set and label checks
    - _Requirements: 1.4, 3.1, 3.2, 10.1_

- [x] 2. Add domain tests in `tests/domain/release.test.ts`
  - [x] 2.1 Field allowlist, byte determinism, order, `L-1020` / `Shelf check T-099.`, and omitted filenames and borrower references, for profile a (DBT) and profile b (FPT)
  - [x] 2.2 Altered source (both profiles) and old build give no receipt
  - [x] 2.3 Synthetic mutation of real records: duplicate loan IDs with distinct keys, null loan ID, missing, empty and recorded next actions, non-held exception not copied
  - [x] 2.4 Mismatched digest makes `buildReceipt` throw
  - _Requirements: 11.1 to 11.6_

- [x] 3. Integrate the receipt into `VerifyWorkspace`
  - [x] 3.1 Edit `src/ui/verify/verify-workspace.tsx`
    - `useRef` epoch bumped by `clearReplay()`; stale `check()` and `replay()` results are dropped; `clearReplay()` resets `busy`
    - Receipt held in the replay success state; control shown only when that state exists and the screen is not busy
    - Button `Download replay receipt` with `aria-describedby="receipt-evidence receipt-disclosure"`, saved through `download(name, bytes, 'application/json')`
    - Status announcement ends with `Replay receipt available.`
    - _Requirements: 1.1 to 1.8, 6.1 to 6.3, 7.1, 7.2, 8.1, 8.2, 8.4, 9.1 to 9.4, 10.4_

- [x] 4. Run typecheck, build and the Vitest suite (101 passing tests)
  - _Requirements: 10.3, 11.6_

- [x] 5. Extend the Playwright release, local-case and keyboard tests
  - Both profiles; release, expected release ID or original change removes the control; `L-1020` with `Shelf check T-099.`; no network request
  - _Requirements: 8.2, 11.7, 11.8, 11.9, 11.10_

- [x] 6. Verify the 69-file answer key and reproduce all 70 synthetic binary inputs
  - _Requirements: 8.3, 10.1, 10.2_

- [x] 7. Record Kiro authorship and the independent verification in the proof and build log
  - _Requirements: 11.11_

## Notes

- No commit, push, deploy, publication or submission without the owner's explicit go-ahead in the current session. Commits end with a `Built-with:` trailer naming the tool.
