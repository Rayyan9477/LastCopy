# Requirements Document

## Introduction

The Verify screen of Last Copy checks release integrity and then replays the review with the exact original files through `replayRelease`. This feature adds a downloadable replay receipt: a small, deterministic JSON file that records the outcome of one successful, digest-checked replay. The receipt is verification evidence only. It is separate from the release wire format (manifest schema `lastcopy.manifest/1` and its eight outputs), which stays unchanged. All processing stays in the browser.

## Glossary

- **Verify_Screen**: The standalone verification view implemented in `src/ui/verify/verify-workspace.tsx`.
- **Replay**: The recomputation performed by `replayRelease` in `src/verify/replay.ts` from a VerifiedRelease and the attached original files.
- **Matched_Replay**: A Replay that completes without error, so that the recomputed business digest, label and decision-set digest equal the values in the manifest, and the recorded build equals the running build.
- **Receipt_Builder**: The pure function that turns a Matched_Replay and its VerifiedRelease into a Replay_Receipt.
- **Replay_Receipt**: The JSON document with schema identity `lastcopy.replay-receipt/1` that the Receipt_Builder produces.
- **Receipt_Control**: The download control and its adjacent disclosure text on the Verify_Screen.
- **Physical_Row_Key**: The `key` of a loan record in the recomputed BusinessRecords. It identifies one physical source row.
- **Held_Loan**: A loan record whose `disposition` is `held`.
- **Next_Action**: The recorded `nextAction` text of the row exception whose `disposition` is `held` for a Held_Loan, or null when none is recorded.
- **Canonical_Encoder**: The existing `canonicalJson` and byte encoding in `src/domain/digests.ts` and the export module.
- **Download_Path**: The existing `download(name, bytes, type)` function in `src/ui/release/download.ts`.
- **Input_Set**: The chosen release files, the expected release ID and the chosen original files.

## Requirements

### Requirement 1: Offer a receipt only after a matched replay

**User Story:** As a release verifier, I want a receipt only when a replay with the exact originals has matched, so that the receipt never overstates what was checked.

#### Acceptance Criteria

1. WHEN a Replay completes as a Matched_Replay, THE Verify_Screen SHALL show the Receipt_Control.
2. WHILE only integrity verification has passed and no Replay has completed, THE Verify_Screen SHALL hide the Receipt_Control.
3. IF a Replay fails or throws an error, THEN THE Verify_Screen SHALL hide the Receipt_Control and SHALL remove any receipt held from an earlier Replay.
4. WHILE the recorded build of the release differs from the running build, THE Verify_Screen SHALL hide the Receipt_Control.
5. WHEN the Input_Set changes in any way, THE Verify_Screen SHALL remove the receipt and hide the Receipt_Control before any further check or Replay begins.
6. WHEN a new integrity check or a new Replay starts, THE Verify_Screen SHALL remove the receipt and hide the Receipt_Control until that Replay completes as a Matched_Replay.
7. WHILE the Verify_Screen is busy with a check or Replay, THE Verify_Screen SHALL hide the Receipt_Control.
8. WHEN the Receipt_Control is removed, THE Verify_Screen SHALL discard the receipt bytes so that no earlier download offer can be activated.

### Requirement 2: Receipt content

**User Story:** As a release verifier, I want the receipt to name the verified release and the replayed result, so that a reader can compare it with the release.

#### Acceptance Criteria

1. THE Receipt_Builder SHALL produce a Replay_Receipt with exactly these top-level fields: `schema`, `releaseId`, `app`, `basisDigest`, `decisionSetDigest`, `businessDigest`, `originals` and `heldLoans`.
2. THE Receipt_Builder SHALL set `schema` to `lastcopy.replay-receipt/1`.
3. THE Receipt_Builder SHALL set `releaseId` to the release ID of the VerifiedRelease.
4. THE Receipt_Builder SHALL set `app` to an object with exactly the fields `version` and `build`, copied from the release basis.
5. THE Receipt_Builder SHALL set `basisDigest` from the release basis and `decisionSetDigest` from the recomputed run.
6. THE Receipt_Builder SHALL set `businessDigest` to the digest computed by the Replay.
7. THE Receipt_Builder SHALL list each original as an object with exactly the fields `role` and `sha256`, using the role and SHA-256 recorded in the release basis, for every recorded original role.
8. THE Receipt_Builder SHALL list each Held_Loan as an object with exactly the fields `key`, `loanId` and `nextAction`.
9. THE Receipt_Builder SHALL set `key` to the Physical_Row_Key of the Held_Loan.
10. WHEN a Held_Loan has no loan ID, THE Receipt_Builder SHALL set `loanId` to null.
11. WHEN a Held_Loan has a recorded Next_Action, THE Receipt_Builder SHALL set `nextAction` to that exact string.
12. WHEN a Held_Loan has no recorded Next_Action, THE Receipt_Builder SHALL set `nextAction` to null, which is distinct from any recorded string including the empty string.
13. WHEN several Held_Loans share one loan ID, THE Receipt_Builder SHALL list one entry for each distinct Physical_Row_Key.
14. THE Receipt_Builder SHALL list each Physical_Row_Key at most once.
15. WHEN no loan is held, THE Receipt_Builder SHALL set `heldLoans` to an empty array.

### Requirement 3: Source of the receipt values

**User Story:** As a release verifier, I want the receipt built from the replayed records, so that it reflects verified evidence and not what the screen happens to display.

#### Acceptance Criteria

1. THE Receipt_Builder SHALL derive `heldLoans` from the BusinessRecords that `projectRecords` produces from the replay run and journal.
2. THE Receipt_Builder SHALL take `businessDigest` from the Replay result, which equals `manifest.businessDigest` for a Matched_Replay.
3. THE Receipt_Builder SHALL read no value from component state, form inputs or rendered text.
4. IF the receipt `businessDigest` differs from `manifest.businessDigest`, THEN THE Receipt_Builder SHALL refuse to produce a Replay_Receipt.

### Requirement 4: Deterministic encoding

**User Story:** As a release verifier, I want identical replays to give identical receipts, so that receipts can be compared byte for byte.

#### Acceptance Criteria

1. THE Receipt_Builder SHALL order `originals` by `role` in ascending code-unit order.
2. THE Receipt_Builder SHALL order `heldLoans` by `key` in ascending code-unit order.
3. THE Receipt_Builder SHALL omit wall-clock time, run counters, random values and machine identifiers.
4. THE Receipt_Builder SHALL encode the Replay_Receipt with the Canonical_Encoder.
5. WHEN the same release is replayed twice with the same originals, THE Receipt_Builder SHALL produce byte-identical receipts.
6. FOR ALL Replay_Receipt values, decoding the encoded bytes then encoding them again SHALL produce the original bytes (round-trip property).

### Requirement 5: Omitted data

**User Story:** As a release owner, I want the receipt to leave out personal and raw data, so that sharing it exposes only verification facts.

#### Acceptance Criteria

1. THE Receipt_Builder SHALL omit borrower references, reviewer names and reviewer identifiers from the Replay_Receipt.
2. THE Receipt_Builder SHALL omit source filenames and filesystem paths from the Replay_Receipt.
3. THE Receipt_Builder SHALL omit raw archive bytes and memo bytes from the Replay_Receipt.
4. THE Receipt_Builder SHALL omit decision rationales from the Replay_Receipt.
5. THE Receipt_Builder SHALL exclude every field not listed in Requirement 2 from the Replay_Receipt.

### Requirement 6: Next-action disclosure

**User Story:** As a release owner, I want to be told that next-action text is included, so that I do not share free text by accident.

#### Acceptance Criteria

1. WHEN the Receipt_Control is shown, THE Verify_Screen SHALL display disclosure text beside the download control stating that the receipt includes the recorded next-action text, which may contain free text entered by reviewers.
2. THE Verify_Screen SHALL associate the disclosure text with the download control through `aria-describedby`.
3. THE Verify_Screen SHALL prompt the verifier to review the recorded next-action text before sharing the receipt.

### Requirement 7: Presentation as evidence

**User Story:** As a release verifier, I want the receipt described as evidence, so that nobody takes it as an approval.

#### Acceptance Criteria

1. THE Verify_Screen SHALL describe the receipt as verification evidence of a matched replay.
2. THE Verify_Screen SHALL describe the receipt as unsigned and identify the reviewed release as the record of migration decisions.
3. THE Replay_Receipt SHALL contain no field named or worded as a signature, approval, certification or migration authorization.

### Requirement 8: Download path and local processing

**User Story:** As a release owner, I want the receipt created and saved locally, so that my files stay in the browser.

#### Acceptance Criteria

1. WHEN the user activates the download control, THE Verify_Screen SHALL save the receipt bytes through the Download_Path with media type `application/json`.
2. THE Verify_Screen SHALL create and save the receipt without any network request.
3. THE Receipt_Builder SHALL use only existing modules and add no dependency to `package.json`.
4. THE Verify_Screen SHALL name the downloaded file from the release ID and the schema name only.

### Requirement 9: Accessibility

**User Story:** As a keyboard or screen-reader user, I want to find and operate the receipt control, so that I can save the receipt.

#### Acceptance Criteria

1. THE Receipt_Control SHALL be a native button operable by keyboard with Enter and Space.
2. WHEN the Receipt_Control appears, THE Verify_Screen SHALL announce through the existing status region that a replay receipt is available.
3. WHEN the Receipt_Control is removed because the Input_Set changed, THE Verify_Screen SHALL keep the existing status region free of a stale receipt announcement.
4. THE Receipt_Control SHALL have an accessible name that identifies it as the replay receipt download.

### Requirement 10: Unchanged release and fixtures

**User Story:** As a maintainer, I want the release format and answer key untouched, so that existing guarantees still hold.

#### Acceptance Criteria

1. THE System SHALL keep the manifest schema `lastcopy.manifest/1`, the eight release outputs and the release ID derivation unchanged.
2. THE System SHALL leave the files under `fixtures/` and every `expected*.json` unchanged.
3. WHEN the existing test suite runs after the change, THE System SHALL pass every test that passed before the change.
4. THE System SHALL leave the existing build-bound demo unchanged.

### Requirement 11: Test scope

**User Story:** As a maintainer, I want focused unit checks and a full browser lifecycle check, so that the behavior is proven.

#### Acceptance Criteria

1. THE unit tests SHALL check that a built receipt has exactly the fields in Requirement 2 and no extra fields.
2. THE unit tests SHALL check byte-identical output for repeated identical input and the sort order of `originals` and `heldLoans`.
3. THE unit tests SHALL check that a missing Next_Action gives null and a recorded Next_Action gives its string.
4. THE unit tests SHALL check that two Held_Loans sharing one loan ID give two entries with different keys.
5. THE unit tests SHALL check that borrower, reviewer, rationale, filename and path strings seeded into the input do not appear in the encoded receipt.
6. THE unit tests SHALL check that no receipt is produced when the Replay did not match, and that the screen state removes the receipt on every invalidating change listed in Requirement 1.
7. THE browser test SHALL run the full lifecycle for the dBASE III plus DBT profile (`fixtures/golden/cedar-street/profile-a`) and for the Visual FoxPro plus FPT profile (`profile-b`): verify the release, replay with the originals, see the Receipt_Control with its disclosure, download the receipt and compare the content with the expected receipt.
8. THE browser test SHALL check for each profile that changing the release, the expected release ID or any chosen original removes the Receipt_Control.
9. THE browser test SHALL check that the Cedar Street receipt holds `L-1020` with Next_Action `Shelf check T-099.`.
10. THE browser test SHALL check that the lifecycle makes no network request.
11. THE test results SHALL be recorded in `docs/proof/kiro.md` with the real tool, scope and limitations.

## Out of Scope

- Signing, certification or any cryptographic attestation of the receipt.
- Timestamps or any wall-clock value.
- Uploading, sharing or publishing the receipt.
- Any claim of authority to migrate.
- Changing the release format, manifest, outputs or release ID.
- Receipts for integrity-only verification or for failed or stale replays.
- Git commits, deployment and submission.
