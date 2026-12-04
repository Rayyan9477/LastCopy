# Design Document

## Overview

The replay receipt is a small JSON file that records one matched replay on the Verify screen. A pure builder, `src/verify/receipt.ts`, turns a `VerifiedRelease` and the replay's own records into a typed `ReplayReceipt` and its canonical bytes. `replayRelease` calls it only on the path where the exact originals, build, recomputed business digest, decision-set digest and label all match, and returns the result as `receipt`. `VerifyWorkspace` keeps the receipt bytes inside its single replay success state, so any change to the inputs, any new check or replay and any error clears it, and a replay that resolves late is dropped by a `useRef` epoch. A download button saves the bytes through the existing `download()`.

The receipt is verification evidence only. It is not a signature and not authority to migrate. The release wire format (`lastcopy.manifest/1`, the eight outputs, the release ID) does not change, and nothing under `fixtures/` is touched.

Design decisions:

- **Reuse the replay's records.** `recompute` already projects the records once to compute the business digest and now also returns them. The builder reads `replay.records` and does not project again (Req 3.1, 3.3).
- **Reuse the existing encoder.** `jsonBytes` from `src/export/jsonl.ts` sorts object keys by code unit and appends one newline. It is the encoder the release already uses, so no new dependency is needed (Req 4.4, 8.3).
- **Epoch guard instead of abort.** `replayRelease` is not cancellable. A counter in a `useRef` is bumped by `clearReplay()` and compared when a check or replay resolves. This also fixes the same late-resolve risk in `check()`.
- **No separate slot or reducer.** The receipt lives in the one `replayed` success state; `clearReplay()` and `clearVerification()` remove it.

Research notes (no external sources needed): the design is built from the existing modules read for this task: `replay.ts` (`replayRelease` returns `{ base, run, businessDigest }` and throws on any mismatch), `integrity.ts` (`VerifiedRelease` carries `releaseId`, `manifest`, `basis`, `journal`, `records`), `records.ts` (`projectRecords`, row exceptions carry `nextAction`) and `case-basis.ts` (`OriginalDescriptor` has `role`, `name`, `sha256`). The receipt must take only `role` and `sha256` from the descriptor.

## Architecture

```mermaid
flowchart LR
  V[verifyRelease / verifyReleaseFiles] --> VR[VerifiedRelease]
  VR --> RR[replayRelease]
  O[Original files] --> RR
  RR --> B[buildReceipt on full match]
  B --> E[jsonBytes]
  E --> S[replay success state]
  S --> D[download button]
  D --> DL["download(name, bytes, 'application/json')"]
```

```mermaid
stateDiagram-v2
  [*] --> Empty
  Empty --> Pending: replay starts (epoch++)
  Pending --> Offered: matched and epoch current
  Pending --> Empty: error, or epoch changed
  Offered --> Empty: input change, new check, new replay, error
```

Files:

| File | Change |
| --- | --- |
| `src/verify/receipt.ts` | New. `buildReceipt`, `receiptFileName`, types. |
| `src/verify/replay.ts` | Edit. `recompute` also returns its records; `replayRelease` returns `receipt` on a full match. |
| `src/ui/verify/verify-workspace.tsx` | Edit. Epoch ref, receipt in the replay success state, receipt control. |
| `tests/domain/release.test.ts` | Edit. Receipt tests on both Cedar Street memo profiles. |
| `tests/e2e/release.mjs`, `tests/e2e/local-cases.mjs`, `tests/e2e/polish.mjs` | Codex browser lifecycle and keyboard checks. |

No other file changes. `package.json` is unchanged. The separate `receipt-slot.ts` reducer and per-property unit files in the first draft are dropped.

## Components and Interfaces

### `src/verify/receipt.ts`

```ts
import type { BusinessRecords } from '../export/records.ts';
import type { OriginalRole } from '../persistence/case-basis.ts';
import type { VerifiedRelease } from './integrity.ts';

export const receiptSchema = 'lastcopy.replay-receipt/1' as const;

export interface ReplayReceipt {
  schema: typeof receiptSchema;
  releaseId: string;
  app: { version: string; build: string };  // copied from basis.app
  basisDigest: string;
  decisionSetDigest: string;
  businessDigest: string;
  originals: { role: OriginalRole; sha256: string }[];
  heldLoans: { key: string; loanId: string | null; nextAction: string | null }[];
}

export interface MatchedReplay {
  run: { decisionSetDigest: string; label: string };
  records: BusinessRecords;   // the replay's own projection
  businessDigest: string;
}
export interface BuiltReceipt { receipt: ReplayReceipt; bytes: Uint8Array }

export function buildReceipt(release: VerifiedRelease, replay: MatchedReplay): BuiltReceipt;
export const receiptFileName = (releaseId: string): string;
```

`buildReceipt` steps:

1. `requireValue` that the replay's business digest, decision-set digest and label equal the manifest values. If not, throw and produce nothing (Req 3.4).
2. Collect `nextAction` of every `replay.records.exceptions` row with `kind === 'row'` and `disposition === 'held'` into a `Map` by `key` (one linear pass).
3. For every `replay.records.loans` row with `disposition === 'held'`, build `{ key, loanId: row.loanId ?? null, nextAction: map.get(key) ?? null }`. An empty string stays a string (Req 2.12). `key` is unique per physical row, so loans that share a loan ID give separate entries (Req 2.13, 2.14).
4. `originals = release.basis.originals.map(({ role, sha256 }) => ({ role, sha256 }))`. The explicit map keeps `name` and `memoKind` out (Req 5.2).
5. Sort `originals` by `role` and `heldLoans` by `key` with a code-unit comparator (`a < b ? -1 : a > b ? 1 : 0`).
6. `app` is `{ version: basis.app.version, build: basis.app.build }`; `releaseId`, `basisDigest`, `decisionSetDigest`, `businessDigest` come from the release and replay.
7. `bytes = jsonBytes(receipt)`.

`replayRelease` calls `buildReceipt(release, replay)` after its own build, digest, decision-set and label checks, and returns `{ ...replay, receipt }`.

The function reads no clock, random source or DOM. It does not mutate `release` or `replay`.

`receiptFileName(releaseId)` returns `releaseId + '.lastcopy-replay-receipt.json'`. It uses only the release ID and the schema name (Req 8.4).

### `VerifyWorkspace` changes

- `const epoch = useRef(0)`. The replay success state becomes `{ businessDigest, receipt: Uint8Array, name }`.
- `clearReplay()` bumps the epoch, clears the success state, announcement and error, and sets `busy` to false. `clearVerification()` calls `clearReplay()`, so file selection, expected-ID edits and `OriginalPicker`'s `onSelectionChange` all drop the receipt (Req 1.5, 1.8).
- `check()` and `replay()` call the clear function first, capture `mine = epoch.current`, then set `busy`. After each `await` they return without setting state when `mine !== epoch.current`; the catch and finally blocks also check it.
- On success `replay()` stores `receipt.bytes` from `replayRelease` in the success state. Errors go to the existing `setError` path and leave no receipt (Req 1.3).
- The control renders inside the `Replay result` region only when the success state exists and `busy` is false. The build condition is guaranteed by `replayRelease` (Req 1.4, 1.7).
- Status text becomes `'Replay matched. ' + heldSummary + ' Replay receipt available.'`. Clearing resets `announcement`, so no stale receipt announcement remains (Req 9.2, 9.3).

Receipt control markup, inside the existing `Replay result` region:

```tsx
<div className="receipt-control">
  <h3>Replay receipt</h3>
  <p id="receipt-evidence">Unsigned evidence of a matched replay. Migration decisions are recorded in the reviewed release.</p>
  <p id="receipt-disclosure">This JSON includes reviewer-entered next actions. Review those actions before sharing.</p>
  <button type="button" className="secondary"
    aria-describedby="receipt-evidence receipt-disclosure"
    onClick={() => download(replayed.name, replayed.receipt, 'application/json')}>Download replay receipt</button>
</div>
```

It is a native `<button>`, so Enter and Space work (Req 9.1). The accessible name is "Download replay receipt" (Req 9.4). `download()` creates an object URL locally and makes no request (Req 8.2).

## Data Models

Example receipt for Cedar Street (shape only; digests shortened):

```json
{"app":{"build":"…","version":"…"},"basisDigest":"…","businessDigest":"…","decisionSetDigest":"…",
 "heldLoans":[{"key":"loans:20","loanId":"L-1020","nextAction":"Shelf check T-099."}],
 "originals":[{"role":"catalogue","sha256":"…"},{"role":"catalogue-memo","sha256":"…"},{"role":"loans","sha256":"…"},{"role":"loans-memo","sha256":"…"},{"role":"report","sha256":"…"}],
 "releaseId":"…","schema":"lastcopy.replay-receipt/1"}
```

The approved Cedar Street fixture places L-1020 at physical row key `loans:20`.

Field rules:

| Field | Source | Notes |
| --- | --- | --- |
| `schema` | constant | `lastcopy.replay-receipt/1` |
| `releaseId` | `release.releaseId` | SHA-256 of `manifest.json` |
| `app` | `release.basis.app` | exactly `version`, `build` |
| `basisDigest` | `release.basis.basisDigest` | equals `manifest.basisDigest` after verification |
| `decisionSetDigest` | `replay.run.decisionSetDigest` | equals manifest value for a matched replay |
| `businessDigest` | `replay.businessDigest` | equals `manifest.businessDigest` |
| `originals[]` | `release.basis.originals` | `role`, `sha256` only; sorted by role |
| `heldLoans[]` | `replay.records` (from `recompute`) | `key`, `loanId \| null`, `nextAction \| null`; sorted by key |

Value states stay distinct: `loanId` and `nextAction` are `null` when absent, and an empty or whitespace string recorded as a next action stays a string. No field is named or worded as signature, approval, certification or migration authorization.

Omitted by construction: borrower references, reviewer names and IDs, filenames and paths, raw archive and memo bytes, rationales, timestamps, counters.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Reflection on redundancy: the field-set, `app`, `originals` and digest-copy criteria (2.1 to 2.7, 5.5, 7.3) collapse into one shape property. The held-loan criteria (2.8 to 2.15) collapse into one property. The ordering and determinism criteria (4.1 to 4.5) form one property, and the round trip (4.6) is separate because it covers decoding. The omission criteria (5.1 to 5.4) share one seeded-string property.

### Property 1: Receipt shape and copied values

*For any* verified release and matched replay, the built receipt has exactly the top-level fields `schema`, `releaseId`, `app`, `basisDigest`, `decisionSetDigest`, `businessDigest`, `originals` and `heldLoans`; `app` has exactly `version` and `build`; each original has exactly `role` and `sha256`, one per original in the basis; and `schema`, `releaseId`, the three digests and `app` equal their sources.

**Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 5.5, 7.3**

### Property 2: Held loans are the distinct held physical rows

*For any* run whose loans include any mix of held and non-held rows, with any pattern of shared loan IDs, missing loan IDs, and recorded, missing or empty next actions, `heldLoans` contains exactly one entry for each loan row with `disposition 'held'`, with unique keys; each entry has exactly `key`, `loanId` and `nextAction`; `loanId` is null exactly when the row has none; `nextAction` is the recorded string (including the empty string) or null exactly when none is recorded; and `heldLoans` is empty when no loan is held.

**Validates: Requirements 2.8, 2.9, 2.10, 2.11, 2.12, 2.13, 2.14, 2.15, 3.1**

### Property 3: Deterministic, sorted encoding

*For any* verified release and matched replay, building the receipt twice gives byte-identical output; `originals` are ordered by `role` and `heldLoans` by `key` in ascending code-unit order, whatever the input order; and the output contains no value derived from time, counters or random sources.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5**

### Property 4: Encoding round trip

*For any* valid `ReplayReceipt`, decoding its encoded bytes as UTF-8 JSON and encoding the result with `jsonBytes` gives the original bytes.

**Validates: Requirements 4.6**

### Property 5: Omitted data never appears

*For any* input in which borrower references, reviewer names and IDs, decision rationales, original file names, paths and memo byte markers are seeded with unique marker strings, none of the marker strings appears in the encoded receipt, while a seeded next-action string does appear.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 6.1**

### Property 6: Digest equality gate

*For any* replay whose `businessDigest` differs from `release.manifest.businessDigest`, `buildReceipt` throws and returns no receipt; for any replay whose digest equals the manifest value, the receipt's `businessDigest` equals the manifest value.

**Validates: Requirements 2.6, 3.2, 3.4**

### Property 7: Stale-result rejection

*For any* check or replay that started before an invalidating change (input change, new check, new replay, error), its late result never sets the replay success state or the busy flag. This is covered by the browser test and the `VerifyWorkspace` epoch guard; it is not a separate pure reducer.

**Validates: Requirements 1.3, 1.5, 1.6, 1.8**

### Property 8: Building does not change the release

*For any* verified release and matched replay, `buildReceipt` leaves the release object and its file bytes unchanged, so `releaseId`, `manifest.json` bytes and the eight output hashes are identical before and after.

**Validates: Requirements 10.1**

### Property 9: File name uses only the release ID

*For any* 64-character hex release ID, `receiptFileName` returns the ID followed by `.lastcopy-replay-receipt.json` and contains nothing else derived from the release.

**Validates: Requirements 8.4**

## Error Handling

| Condition | Behavior |
| --- | --- |
| `replayRelease` throws (hash mismatch, wrong build, differing digest) | Existing `setError` message; no receipt state. |
| `buildReceipt` throws (digest, decision-set digest or label differs from manifest) | Thrown inside `replayRelease`; same `setError` path; no download offered. |
| Result arrives after inputs changed or a newer action began | Dropped by the epoch check. No state is set, including `busy`. |
| Recorded build differs from running build | Existing alert replaces the picker; no receipt is possible. |
| `download()` fails in the browser | No special handling; the button can be activated again. The bytes are in memory only. |
| Input change while busy | `clearReplay()` bumps the epoch and resets `busy`, so the abandoned call cannot leave the screen busy. |

No receipt is ever built from a partial result. Errors never expose borrower data because the receipt holds none, and error messages are the existing ones.

## Testing Strategy

Tests are example-based `vitest` cases in `tests/domain/release.test.ts`, using the real Cedar Street fixtures in both memo profiles (DBT and FPT). One small synthetic mutation of real records exercises duplicate loan IDs and missing, empty and recorded next actions; it is labelled as such in the test. The earlier plan for `fast-check` property files and a pure slot reducer is dropped. The React rendering, the download and the browser lifecycle are covered by the browser test.

### Unit tests (example-based, `vitest`)

- Exact field set of a built receipt, with no extras (Req 11.1).
- Byte-identical output for repeated replays; order of `originals` and `heldLoans` (Req 11.2).
- Missing next action gives `null`; recorded text gives that text; recorded empty string stays `""` (Req 11.3).
- Two held loans sharing one loan ID give two entries with different keys (Req 11.4).
- Original filenames and borrower references are absent from the bytes (Req 11.5).
- Altered source and old build give no receipt; `buildReceipt` throws for a mismatched digest (Req 11.6).
- A non-held exception's next action does not reach `heldLoans`.
- Screen-state, download and accessibility checks are made in the browser test.
- Regression: the existing suite and `check:answer-key` still pass; `package.json` and `fixtures/` are unchanged.

### Browser tests (Playwright)

For both `fixtures/golden/cedar-street/profile-a` (dBASE III plus DBT) and `profile-b` (Visual FoxPro plus FPT):

1. Build or load the release for the profile, open Verify, choose the release and check integrity.
2. Attach the originals for the profile and replay. Confirm the `Replay result` region, the Receipt control and its disclosure.
3. Download the receipt and compare it with the expected receipt, which is derived from the release's own `manifest.json`, `basis.json` and `loans.jsonl` and not from the receipt itself.
4. For Cedar Street, confirm `heldLoans` contains `L-1020` with `nextAction` `Shelf check T-099.`.
5. After a match, change in turn the release file, the expected release ID, and one chosen original. Each change removes the Receipt control (Req 11.8).
6. Record network requests with `page.on('request')` for the whole lifecycle and assert that none leaves the page origin and none carries receipt data (Req 11.10).

Results, tool, scope and limitations are recorded in `docs/proof/kiro.md` (Req 11.11). The Cedar Street originals button in the picker is a bundled-demo shortcut for the profile-a case only; profile-b uses `setInputFiles` with the fixture originals.

Limitations: the receipt tests use the real intake on the Cedar Street fixtures, with one synthetic record mutation. Real browser behavior for `download()` is covered only by the Playwright download event.
