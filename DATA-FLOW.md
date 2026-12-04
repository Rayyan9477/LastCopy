# Last Copy data flow and contracts

This document owns the entities, digests, business rules, issue and diagnostic codes, release labels and the export contract. Byte layouts live in [ARCHITECTURE.md](ARCHITECTURE.md); expected fixture answers live in [FIXTURES.md](FIXTURES.md).

## Entities

| Entity | Fields and identity |
|---|---|
| Case | caseId, title, revision (an integer incremented on each commit), autosave choice |
| Source | sha256, byteSize, role (catalogue, loans, catalogue-memo, loans-memo, report), originalName (display only), profileId, schemaFingerprint, paired memo sha256, pairing state, pairing confirmation (actor label, time) when confirmed |
| Locator | role + source sha256 + physical record ordinal + byte range + field; or report sha256 + page + region |
| RowObservation | ordinal, byte range, deletion byte and flag, beyondDeclaredCount, field observations |
| FieldObservation | field, type, byte range, raw bytes, value state, typed value when known, diagnostic codes |
| MappingVersion | Field map per role (item code, loan ID, issue date, return date, borrowerRef, display fields); code page choice per source; date policy for character-typed dates (format and century pivot); conventions for blank, null and zero dates; schemaFingerprint |
| ControlLine | lineId, report sha256, page, region, kind (line or total), transcribed loanId, itemCode and issueDate (or the total), method (keyed, text-layer, ocr), confirmedBy, independence `parser-independent` |
| Evidence | evidenceId, kind (shelf-check or borrower-confirmation), subject (item code or loan ID), result (present, absent, confirmed-out, confirmed-returned), checkedOn, actor label, note, independence `system-independent` |
| ReviewBasis | Sources (role, sha256), mappingDigest, scope (branch, period), controlDate, cutoverDate, controlLinesDigest, rulesVersion, basisDigest |
| Issue | issueKey, code, subject, affected locators, state |
| Decision | decisionId, subject (issueKey, policyId, or a row for a row override), basisDigest at commit, dependencyDigest, outcomes, citations, rationale, next action (for holds), actor label, time, supersedes |
| Policy | policyId, rule text, scope, actor label, time; produces one decision per affected issue |
| Run | runId, basisDigest, decisionSetDigest, nonce, status (running, finished, cancelled, superseded) |
| Release | releaseId, runId, label, comparison, count ledger, digests, outputs |

The schemaFingerprint is the sha256 of the canonical list of version byte and field descriptors (name, type, length, decimals, flags). The actor label is a local, user-entered attribution. The application does not verify identity or notarize an audit.

### Dispositions and decision outcomes

| Decision outcome | Loan row disposition | Catalogue row disposition |
|---|---|---|
| accept-open | accepted-open | accepted |
| accept-historical | historical | n/a |
| exclude | excluded | excluded |
| hold | held | held |

Every physical row has exactly one disposition per source. A row with no blocking issue takes its derived disposition: accepted-open or historical for loans, accepted for catalogue rows. A row override holds or excludes a row with no underlying source issue. A superseding decision can return it to the disposition derived from its source. The resolved override remains in the decision and issue history.

### Value states

Every field observation has exactly one state:

- `value`
- `blank`
- `null`
- `malformed`
- `undecoded`: raw text waiting for a confirmed code page
- `memo-limited`: a memo exceeds the read limit. The pointer bytes and their locator remain available.
- `unsupported`
- `null-unsupported`: a nullable field whose null flag cannot be read
- `memo-missing`
- `memo-unverified`

Blank, null and malformed never collapse into each other. A blank or null value counts as "no recorded return" only under a convention the confirmed mapping states. Identifiers are strings with leading zeros kept. Dates are calendar dates (YYYY-MM-DD) with no time zone. Numbers are exact decimal strings. In `loans.jsonl` the return state is one of `recorded` (with date), `none-recorded`, `closed-by-evidence` (with no date, citing evidence) or `unknown`.

### Adapter result and coverage

```ts
interface AdapterResult {
  profileId: 'A-dbase3' | 'B-vfp' | null;
  sourceSha256: string;
  sourceBytes: Uint8Array;
  header: { version: number | null; lastUpdate: string | null; declaredRows: number; headerLength: number; recordLength: number; codePageMark: number; tableFlags: number };
  fields: { name: string; type: string; offset: number; length: number; decimals: number; flags: number; supported: boolean }[];
  rows: RowObservation[];
  coverage: { headerBytes: number; declaredRows: number; observedRows: number; beyondDeclared: number; missingRows: number; truncatedOrdinal?: number; unreadTailBytes: number; eofMarker: 'present' | 'absent' };
  memo?: { expectedKind: 'dbt' | 'fpt'; kind?: 'dbt' | 'fpt'; sourceSha256?: string; bytes?: Uint8Array; pairing: 'missing' | 'inconsistent' | 'structurally-consistent' };
  diagnostics: { code: string; locator: Locator; detail?: string }[];
}
```

The record area starts at the header length. It ends at the first record position whose first byte is 0x1A, or at the last complete record in the file. Claimed lengths never cause an allocation beyond the physical file. Coverage obeys these identities for every source:

- `observedRows` = the complete records in the record area;
- `beyondDeclared` = max(0, observedRows − declaredRows);
- `missingRows` = max(0, declaredRows − observedRows);
- headerBytes + observedRows × recordLength + unreadTailBytes + (1 if eofMarker is present) = file size. For accepted headers, headerBytes equals headerLength. Invalid headers use the physically bounded header span and expose the remaining bytes as unread. The worker transfers the original byte buffers into the case session; case-file persistence still excludes them.

## Digests

Every digest is lowercase hex SHA-256 over canonical JSON: UTF-8, object keys sorted, no insignificant whitespace, non-integer numbers written as strings, and arrays in the order stated here.

| Digest | Input |
|---|---|
| mappingDigest | The MappingVersion |
| controlLinesDigest | Confirmed ControlLines (transcribed fields, page, region), sorted by lineId |
| basisDigest | Sources (role, sha256), mappingDigest, scope, controlDate, cutoverDate, controlLinesDigest, rulesVersion |
| dependencyDigest | See the next section |
| decisionSetDigest | All decisions (active and superseded), policies, evidence records and pairing confirmations, sorted by id |
| businessDigest | Canonical catalogue, loan and exception records, excluding release timestamps |
| releaseId | sha256 of the `manifest.json` bytes |

## Issue identity and decision validity

Identity and validity are kept separate.

- **Identity:** `issueKey = digest(ruleId, role, subjectKey)`, with the subject key declared per rule in the table below. A missing or malformed business key falls back to the physical ordinal. When an issueKey changes, the old issue retires and a new one opens, so a decision is never carried silently.
- **Validity:** `dependencyDigest = digest(ruleId, rule version, cited rows, declared parameters, cited lines and evidence)`.
  - Each cited row is described by role, ordinal, byte range and field, plus the sha256 of its raw row bytes and of any cited memo bytes, plus the typed values of the rule's declared inputs.
  - Row dependencies omit the source file hash, so unchanged rows inside a new copy of a table stay valid. A recorded report citation retains its original hash and locator. A confirmed replacement report in the comparable scope can supply equivalent evidence only if a cited line matches uniquely by typed values, or a cited absence still holds. Replay binds the new original and leaves the old decision snapshot intact.
  - Declared parameters are only those the rule uses: code page, date policy, controlDate, cutoverDate, scope.
- **Recompute after every revision.** After every revision, whether to the basis or to decisions, the domain recomputes the issues and every decision:
  - an unchanged dependencyDigest or uniquely equivalent report evidence can carry a decision after its outcomes and citations pass current review rules;
  - a changed dependencyDigest means **STALE**;
  - an issue whose condition no longer holds becomes **RETIRED**, together with its decisions.
- **Commit.** A commit is accepted only when the decision's basisDigest equals the current basisDigest (compare-and-set). Otherwise the UI reloads the current basis.

| Rule (code) | Subject key | Declared inputs |
|---|---|---|
| DUPLICATE_LOAN_ID | loan ID | Every row with that ID; mapped item, issue and return fields; controlDate and cutoverDate; cited lines |
| ITEM_ALIAS | loan ID | Loan row; raw item code; candidate catalogue row; cited line |
| ORPHAN_LOAN | loan ID | Loan row; item-code index of catalogue rows without a deletion flag in the source (decisions do not change it); controlDate and cutoverDate |
| DELETED_ROW | role + business key | Row; for loan rows, the return field, controlDate and cutoverDate; cited rows and lines |
| DATE_IMPLAUSIBLE | loan ID | Row; issue and return fields; cutoverDate |
| VALUE_UNKNOWN | role + business key + field | Row; field; mapping conventions |
| POLICY_SENSITIVE | loan ID | Row; both candidate date policies; controlDate and cutoverDate |
| MEMO_PAIRING_UNVERIFIED | role | Memo sha256; pairing state; cited memo bytes |
| NOT_ON_REPORT, REPORT_LINE_UNMATCHED, ATTRIBUTE_MISMATCH | loan ID | Rows with that ID; matching lines; controlDate; scope |
| AGGREGATE_MISMATCH, SCOPE_INCOMPARABLE | report | Report total or scope; accepted cohort count; case scope; controlDate |
| POST_CONTROL_MOVEMENT | loan ID | Row; controlDate; cutoverDate |
| Row override (no issue) | role + business key | Row |

## Pipeline

1. **Intake.** Read headers, compute sha256, detect the profile from the version byte plus descriptor and length checks, and propose memo pairings with their pairing state. Only explicit or uniquely compatible pairings are accepted. The operator may confirm a pairing after spot-checking memos against their rows.
2. **Read.** The adapter emits one RowObservation per complete record in the record area, counts unread bytes and emits diagnostics. Text stays undecoded.
3. **Map.** The operator confirms the mapping, code pages, date policy (character-typed dates only), conventions, scope, controlDate and cutoverDate.
   - The preview samples one real row per value class: blank, filled, malformed, high-bit text, and the earliest and latest dates.
   - It also lists the rows whose disposition differs between candidate date policies.
   - Comparison stays disabled until every choice is confirmed.
4. **Control.** The operator attaches the report and confirms ControlLines. Text-layer and OCR output are proposals only.
5. **Reconcile.** Derive dispositions at controlDate and cutoverDate, raise issues, compare against the control at the strongest available level, and compute the roll-forward and possibleRange.
6. **Review.** Each decision, policy, evidence entry or pairing confirmation creates a new revision, and step 5 runs again.
7. **Release.** Release only from a finished, current run. All outputs, the manifest and the case-file projection come from one snapshot.

## Business rules

- **Open at date d:** the row is eligible for inclusion at date d, its issue date is known and on or before d, and either its return state is "no recorded return" under a confirmed convention or its return date is after d. An unknown issue date or return state raises VALUE_UNKNOWN.
- **Two dates:** the register is derived at cutoverDate; comparison uses controlDate.
  - When the two dates differ, the roll-forward shows: open at controlDate + issued after controlDate − returned after controlDate = open at cutoverDate.
  - Every movement is listed with its locator.
  - An independent-evidence closure records an administrative disposition with no inferred return date. A comparable printed loan retained in the control cohort but closed by evidence appears as a separate administrative adjustment.
  - Rows issued after controlDate raise POST_CONTROL_MOVEMENT (information only), have corroboration `none`, and appear in the release limits. Returns after controlDate appear in the roll-forward.
- **Implausible dates:** the cutoverDate is the archive snapshot date. An issue or return date after cutoverDate, or a return date before its issue date, raises DATE_IMPLAUSIBLE.
- **Policy sensitivity:** a row is POLICY_SENSITIVE when its open state at controlDate or its disposition at cutoverDate differs under the alternative date policy. This applies only to character-typed date columns.
- **Alias normalization:** uppercase the code, remove dashes and spaces, and strip leading zeros from the numeric part, so `T7` and `T-007` both normalize to `T7`. ITEM_ALIAS fires when the raw loan item code differs from every live catalogue code but its normalized form matches exactly one.
- **Live catalogue:** catalogue rows without a deletion flag in the source. Catalogue decisions change the exported catalogue, never the orphan test.
- **Deleted rows** enter held with DELETED_ROW and leave only through an explicit decision or a recorded policy. A deletion flag never produces a return, and deletion times are never inferred.
- **Containment:** duplicates, aliases, orphans, deleted rows, unknown values and implausible dates hold only the rows they affect. Unaffected rows export with their coverage disclosed. A selective export never claims completeness.
- **Comparison issues never change a disposition.** They are computed on the cohort after decisions and keep the label at Reviewed with holds until resolved. NOT_ON_REPORT and ATTRIBUTE_MISMATCH can be resolved in one of two ways:
  - by a decision citing system-independent evidence, which records an explained difference;
  - by a decision that excludes or holds the row.
- **Policies:** a policy is one recorded operator rule applied to many issues. It produces one decision per affected issue, with citation kind `policy`.
- **Memo citations:** a decision citing memo text needs a `confirmed` pairing, or it raises MEMO_PAIRING_UNVERIFIED.
- **Verification sheet:**
  - It lists every held row.
  - It adds accepted rows that are policy-sensitive, issued after controlDate, or whose record or linked catalogue item contains high-bit text decoded using a page different from the header declaration. This includes archives without a supported declaration.
  - It also adds two accepted rows: rank the remaining accepted rows by the sha256 of the UTF-8 string `basisDigest + decisionSetDigest + loanId` (hex digests concatenated) and take the two smallest.
- **CSV safety:** in `review.csv`, cells beginning with `=`, `+`, `-`, `@`, tab or carriage return get a leading single quote. JSONL outputs keep the original representation. Every output is hashed over its actual bytes.

## Comparison, corroboration and labels

- **Control cohort:** accepted loan rows whose source dates place them open at controlDate within the case scope. This includes rows that were returned after controlDate and are historical by cutover.
- **Row-keyed comparison** applies when the report has lines. A line matches rows with its loan ID whose disposition is accepted-open or held and which are open at controlDate under their source dates.
  - An accepted row with equal item and issue date means **matched**.
  - A line matching only held rows means **pending**, with no new issue.
  - A line matching no such row raises REPORT_LINE_UNMATCHED.
  - A cohort row with no line raises NOT_ON_REPORT.
  - A matched loan ID with a different item or issue date raises ATTRIBUTE_MISMATCH.
- **Aggregate comparison** applies when only a total exists. A difference raises AGGREGATE_MISMATCH.
- **Comparison state** is one of:
  - `matched`: every line and every cohort row agree, with no pending lines;
  - `explained`: every remaining difference is resolved by decisions citing system-independent evidence;
  - `discrepant`, which includes pending lines;
  - `incomparable`: scope or period differ, raising SCOPE_INCOMPARABLE;
  - `not-provided`.
- **possibleRange** = [cohort count, cohort count + held rows that are open at controlDate under their source dates]. Rows that share a loan ID count once.
- **Row corroboration:** each accepted row has one of the following:
  - `row-keyed`: a matched line;
  - `independent`: a decision cites a shelf check or borrower confirmation;
  - `aggregate`: the control is a total only;
  - `none`: post-control movement or a Source-only case.

  Under the resolution rule above, every cohort row in a comparable case ends as row-keyed, independent or aggregate.

| Comparable control (report provided, scope confirmed equal, controlDate set)? | Any OPEN, HELD or STALE issue? | Corroboration of control-cohort rows | Release label |
|---|---|---|---|
| No | Any | Any | Source-only |
| Yes | Yes | Any | Reviewed with holds |
| Yes | No | Any row aggregate | Reviewed, aggregate only |
| Yes | No | Every row row-keyed or independent | Reviewed and reconciled |

A matching total never changes the label by itself. Rows with corroboration `none` that entered after controlDate do not change the label; they are listed in the limits.

## Codes

### Adapter diagnostics

| Code | Meaning |
|---|---|
| UNSUPPORTED_VERSION | Version byte outside the profiles; header shown, rows not interpreted |
| HEADER_INVALID | Header length or record length disagrees with the field descriptors; rows not interpreted |
| HEADER_COUNT_MISMATCH | Declared record count differs from observedRows |
| ROW_BEYOND_DECLARED_COUNT | Complete record after the declared count; read and flagged |
| TRUNCATED_RECORD | Incomplete final record; its bytes are counted as unread tail |
| EOF_MARKER_ABSENT | No 0x1A after the record area (information) |
| RECORD_AFTER_EOF | Unread bytes after 0x1A span at least one record width and contain bytes other than NUL or repeated end-marker padding. The tail stays outside the register. |
| INVALID_DELETION_BYTE | Deletion byte is neither 0x20 nor 0x2A |
| UNSUPPORTED_FIELD_TYPE | Field type outside the profile; field kept as raw bytes |
| VALUE_MALFORMED | Bytes do not decode under the field type |
| NULL_STATE_UNSUPPORTED | Nullable field whose null flag cannot be read |
| MEMO_FILE_MISSING | Memo field present, companion not supplied |
| MEMO_POINTER_OUT_OF_RANGE | Pointer beyond the memo's next free block or size |
| MEMO_BLOCK_INVALID | FPT block type or length invalid |
| MEMO_TERMINATOR_ABSENT | DBT memo without 0x1A within the physically readable memo bound |
| MEMO_BLOCK_SHARED | A valid DBT or FPT block is referenced by distinct rows. Later pointers retain their own locators. Shared storage alone does not change pairing, field state or disposition. |
| MEMO_PAYLOAD_LIMITED | A memo exceeded the supported read limit before its full payload could be read |
| CODEPAGE_UNDECLARED | Code-page mark 0 with high-bit bytes present |
| CODEPAGE_UNSUPPORTED | Declared code page with no bundled or browser decoder |

### Review issues

| Code | Raised when | Effect |
|---|---|---|
| DUPLICATE_LOAN_ID | Two or more rows share a loan ID | Holds the rows |
| ITEM_ALIAS | See alias normalization | Holds the row |
| ORPHAN_LOAN | The loan's item code matches no live catalogue item, even after normalization | Holds the row |
| DELETED_ROW | Deletion flag set | Holds the row |
| DATE_IMPLAUSIBLE | Issue or return date after cutoverDate, or return before issue | Holds the row |
| VALUE_UNKNOWN | A conclusion depends on a malformed, undecoded, unsupported, null-unsupported, memo-missing or memo-unverified value, or on a blank or null value with no confirmed convention | Holds the row |
| MEMO_PAIRING_UNVERIFIED | A decision cites memo text whose pairing is not confirmed | Holds the row |
| POLICY_SENSITIVE | See policy sensitivity | Holds the row until a decision |
| ROW_BEYOND_DECLARED_COUNT | A row was read beyond the header count | Holds the row |
| NOT_ON_REPORT | A cohort row has no report line | Comparison only |
| REPORT_LINE_UNMATCHED | A report line has no matching row | Comparison only |
| ATTRIBUTE_MISMATCH | Line and row share a loan ID but the item or issue date differs | Comparison only |
| AGGREGATE_MISMATCH | The total differs from the cohort count | Comparison only |
| SCOPE_INCOMPARABLE | Report branch or period differs from the case scope | Comparison only; makes the control not comparable |
| POST_CONTROL_MOVEMENT | A loan was issued after controlDate | Information |

"Comparison only" issues stay OPEN until they are resolved or retire, and while open they keep the label at Reviewed with holds. They never change a row's disposition. Information issues have state INFO and never block.

## States

```mermaid
stateDiagram-v2
  [*] --> OPEN
  OPEN --> RESOLVED: decision accepts or excludes, basis current
  OPEN --> HELD: decision holds with reason and next action
  RESOLVED --> STALE: dependencyDigest changed
  HELD --> STALE: dependencyDigest changed
  HELD --> RESOLVED: superseding decision with new evidence
  STALE --> RESOLVED: superseding decision
  STALE --> HELD: superseding decision
  OPEN --> RETIRED: condition no longer holds
  RESOLVED --> RETIRED: condition no longer holds
  HELD --> RETIRED: condition no longer holds
  STALE --> RETIRED: condition no longer holds
```

```mermaid
sequenceDiagram
  participant UI
  participant D as Domain
  participant W as Worker
  participant S as Case store
  UI->>D: add newer LOANS.DBF as a new source
  D->>W: derive(basis B2, nonce n2)
  W-->>D: late result(B1, n1)
  D->>D: discard (not current)
  W-->>D: result(B2, n2)
  D->>D: match issues by issueKey, recompute dependencyDigest
  D-->>UI: 5 carried, 1 stale (L-1018 bytes changed), release gate closed
  UI->>D: superseding decision
  D->>S: compare the expected stored head and check case ancestry in the same write transaction
```

## Recovery

| Trigger | Behaviour |
|---|---|
| Cancel while reading | `worker.terminate()`; nothing from the attempt is published; state returns to the last commit |
| Worker or tab crash | As above; the autosave or downloaded case file holds the last committed revision |
| Late worker result | Discarded unless both basisDigest and nonce match the current run |
| Original reattached with the same hash | Accepted; derived data recomputed; decisions carried |
| File with a different hash offered as an original | Rejected for reattach (both names and hashes shown); it can be added as a new source, creating a new basis and revalidation |
| Role or schema mismatch | Rejected: the schemaFingerprint differs from the role's recorded fingerprint |
| Mapping, scope, date, ControlLine, evidence or pairing change | New revision; issues and decisions recomputed into carried, stale or retired |
| Commit against an old basis | Rejected by compare-and-set; the UI reloads the current basis |
| Autosave fails (quota, private mode) | Review continues in memory; a banner prompts downloading the case file |
| Portable file has the same case ID and a different browser digest | Read-only under that ID. Open the browser copy or assign a fresh ID with **Open as a separate case**. Decisions, source basis and cited excerpts carry into the separate review. |
| Second tab | Read-only by Web Lock |
| Storage evicted | Reopen from the downloaded case file |
| Release from a different app build | Integrity verifies; replay needs the recorded build |

## Export contract

**Case file** (`*.lastcopy-case.json`, schema `lastcopy.case/1`) contains:

- caseId, revision, app version and build;
- optional revision history, an ordered list of known earlier case digests covered by the current case digest. Legacy files keep their original digest and start recording history when next saved. The history supports local conflict detection. Case files are unsigned, so the digest does not identify the author.
- the ReviewBasis with the full MappingVersion and confirmed ControlLines;
- source descriptors with pairing state and confirmations;
- evidence, policies and decisions;
- cited excerpts (locator, raw hex and decoded value of each row a decision cites).

It is the portable review state for reopening and for a second operator.

**Release bundle** (`*.lastcopy-release.zip`; the zip library is pinned in LC-05, with individual downloads as the fallback). Every file in it is generated from one Release.

| File | Contents |
|---|---|
| `catalogue.jsonl` | Item code, display label, disposition, corroboration, locators, decision references, rule version |
| `loans.jsonl` | Loan ID, item code, borrowerRef, issue date, return state and date, disposition at cutoverDate, corroboration, locators, decision references |
| `exceptions.jsonl` | Held and excluded rows and row overrides: issue codes, reason, affected conclusion, next action |
| `review.csv` | Spreadsheet-friendly reviewed subset with dispositions and formula-safe cells |
| `handoff.html` | Printable summary: label, digests, count ledger, comparison, roll-forward, limits, next owner, held and excluded rows, accepted register; no scripts |
| `verification-sheet.html` | Printable shelf-check list per the verification-sheet rule, with result boxes and date and signature lines |
| `basis.json` | The ReviewBasis fields plus the full MappingVersion and confirmed ControlLines, the rules version and the app build |
| `decisions.jsonl` | Decisions (active and superseded), policies, evidence records and pairing confirmations |
| `manifest.json` | See below |

```json
{
  "schema": "lastcopy.manifest/1",
  "app": { "version": "0.x", "build": "<build sha256>" },
  "rulesVersion": "lc-rules/1",
  "basisDigest": "…", "decisionSetDigest": "…", "businessDigest": "…",
  "dates": { "control": "2026-04-18", "cutover": "2026-04-18" },
  "comparison": { "level": "row-keyed", "state": "matched", "report": 18, "accepted": 18, "possibleRange": [18, 19], "explainedDifferences": 0 },
  "ledger": { "loans": { "physical": 24, "accepted": 18, "historical": 3, "excluded": 2, "held": 1, "unreadBytes": 0 },
              "catalogue": { "physical": 32, "accepted": 30, "excluded": 1, "held": 1, "unreadBytes": 0 } },
  "rollForward": null,
  "label": "Reviewed with holds",
  "outputs": [ { "path": "loans.jsonl", "sha256": "…", "bytes": 0 } ],
  "limits": [ "Control report printed by the legacy system: independent of the parser, not of legacy data" ]
}
```

The manifest lists every other file's hash, not its own. `handoff.html` prints basisDigest, decisionSetDigest and businessDigest. The app shows releaseId (the manifest hash) and lets the user copy it.

### Verification

- **Integrity, bundle alone.** Every file listed in the manifest is present with a matching sha256 and byte count, and the bundle contains no files other than those and `manifest.json`. Recompute in order:
  1. mappingDigest and controlLinesDigest from `basis.json`;
  2. basisDigest from those;
  3. decisionSetDigest from `decisions.jsonl`;
  4. businessDigest from the outputs;
  5. the label implied by the supplied ledger and issue states.

  Bundle-only integrity confirms the file hashes and checks consistency among recorded outputs. The shelf-check sheet must include the held rows and their recorded actions, the accepted open loans issued after the control date, and the minimum open-loan sample implied by the register. Each sampled open-loan ID and tool code must match the typed records. The current sheet layout also exposes borrower references and selection reasons, allowing a borrower check and reconciliation of the reported draw count.

  Replay with the originals confirms the label, the completeness and order of the issues, the source-derived risk flags and the exact sampled rows and printable bytes. An expected release ID from the issuer verifies which bundle was received.
- **Replay, bundle plus originals.** Each original matches its SHA-256 in `basis.json`. The recorded build reruns the review and regenerates the release using the same generator as export. Replay matches the business and decision digests and compares the exact bytes of every output, including the print sheets and manifest.

**Replay receipt** (`<releaseId>.lastcopy-replay-receipt.json`, schema `lastcopy.replay-receipt/1`) is a separate browser-local download after the full release matches. It records the release ID, build, matched digests, original roles and SHA-256 values, and each held physical loan key with its nullable loan ID and recorded next action. Changing the release, expected ID or any selected original clears it. Identical replays produce identical JSON bytes. Read the reviewer-entered actions before sharing the receipt.


