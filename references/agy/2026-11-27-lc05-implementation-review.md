# LC-05 AGY implementation review

AGY CLI returned SUCCESS in conversation `4ceedd74-7e8b-44c1-8016-bb0e76659c61`. The prompt supplied LC-05 code only and instructed AGY to use stdin without tools. Codex adopted these findings:

| Finding | Disposition |
|---|---|
| Lock can leak when a saved revision conflicts | The conflict handler now releases the lease and switches the editor to read-only. Lock acquisition failures leave the portable case usable. |
| Delete races with save and navigation | Delete and save share the same pending transaction guard, and navigation releases the lease after the transaction settles. |
| Old storage head can leak into a reopened session | The hook resets the head on activation, checks for newer stored revisions and guards updates by the active lease. |
| Case lineage can reuse another case or version | Reuse requires the same case ID, build, app and rules version. |
| Repeated report explanations can mask uncovered differences | The verifier counts distinct differences and validates the decision and cited independent evidence for each. The typed record check already rejects empty locator arrays before indexing them. |

## Advisory response

### Concrete Correctness Defects

#### 1. Unreleased writer lock on `RevisionConflict` and unhandled `acquireCase` rejection (`src/ui/release/use-autosave.ts`)
- **Defect:** In `persist`, when `saveRevision` throws `RevisionConflict`, `fail(error)` sets `readOnly` to `true` and disables `autoSave`, but `lease.current` is neither released (`current.release()`) nor cleared. The tab remains in read-only mode while still holding the exclusive `'writer'` lease until unmount or `caseId`/`active` changes, blocking other tabs from acquiring the writer lock.
- **Defect (failure recovery):** In `useEffect`, `acquireCase(caseId).then(...)` has no `.catch(...)` handler. If `acquireCase` rejects, `locking` stays `true` indefinitely, `fail(...)` is never called, and an unhandled promise rejection occurs.

**Safe fix (`src/ui/release/use-autosave.ts`):**
- On `RevisionConflict` in `persist`, release and clear `lease.current` (once `pending.current` settles, or immediately in `fail` when `reason instanceof RevisionConflict`).
- Attach a `.catch((error) => { if (open) { fail(error); setLocking(false); } })` to `acquireCase(caseId)`.

```ts
function releaseLease() {
  const currentLease = lease.current;
  lease.current = undefined;
  if (currentLease) currentLease.release();
}
// In fail(reason):
if (reason instanceof RevisionConflict) {
  setReadOnly(true);
  setError(reason.message);
  releaseLease();
}
// In useEffect:
if (active) {
  void acquireCase(caseId)
    .then(async (next) => { /* existing logic */ })
    .catch((err) => {
      if (!open) return;
      fail(err);
      setLocking(false);
    });
}
```

**Unit cases:**
1. Mock `acquireCase` to return a `'writer'` lease with a `release` spy and `saveRevision` to reject with `RevisionConflict`. Call `persist(doc)` and assert `persist` rejects with `RevisionConflict`, `readOnly` becomes `true`, `autoSave` becomes `false`, and `release` is called once.
2. Mock `acquireCase` to reject with `new Error('Lock backend unavailable')`. Mount the hook with `active = true` and assert `locking` transitions to `false`, `autoSave` is `false`, and `error` is set to the fallback message.

---

#### 2. Unserialized `erase()` races with `persist()`, `choose()`, and unmount (`src/ui/release/use-autosave.ts`)
- **Defect:** `erase()` checks `if (... || pending.current) return;`, but does not store the `deleteStored(...)` promise in `pending.current` and does not route errors through `fail(error)`. While `deleteStored` is awaiting IndexedDB:
  - A concurrent `persist()` or `choose(true, doc)` sees `pending.current === undefined` and can issue `saveRevision` with the stale `head.current`, racing with `deleteStored` and causing a `RevisionConflict` or resurrecting the deleted record.
  - Unmounting while `deleteStored` is in flight sees `pending.current === undefined` and calls `currentLease.release()` before the IndexedDB delete transaction completes.

**Safe fix (`src/ui/release/use-autosave.ts`):**
Track `deleteStored` in `pending.current`, handle errors with `fail(error)`, and clear `pending.current` in `finally`:

```ts
async function erase() {
  const current = lease.current;
  if (!current || current.state !== 'writer' || readOnly || pending.current) return;
  pending.current = (async () => {
    try {
      await deleteStored(caseId, head.current, current);
      head.current = null;
      enabled.current = false;
      setAutoSave(false);
    } catch (err) {
      fail(err);
      if (err instanceof RevisionConflict) throw err;
    }
  })();
  try { await pending.current; }
  finally { pending.current = undefined; }
}
```

**Unit cases:**
1. Defer `deleteStored` with a controllable promise; call `erase()`, then immediately call `persist(doc)` before `deleteStored` resolves. Assert `persist` rejects with `'Wait for the current browser save to finish.'` and `saveRevision` is not called.
2. Unmount the hook while `deleteStored` is pending; assert `lease.release` is not called until the `deleteStored` promise settles.

---

#### 3. Stale `head.current` and cross-case `pending.current` overwrite on `caseId` / `active` change (`src/ui/release/use-autosave.ts`)
- **Defect:** When `caseId` changes or `active` becomes `false`, `head.current` is not reset to `null`. Furthermore, if `caseId` changes while a `persist()` for the previous `caseId` is still in flight, the previous `persist()`'s `head.current = await saveRevision(...)` can resolve after the new `caseId`'s `storedHead(newCaseId)` has already completed, overwriting `head.current` with the previous case's `{ revision, digest }`.

**Safe fix (`src/ui/release/use-autosave.ts`):**
Reset `head.current = null` in `useEffect` whenever `caseId` or `active` changes, and guard the `head.current = ...` assignment in `persist` / `erase` so it only updates if the active `lease.current === current` (i.e., the effect for that `caseId` has not been cleaned up):

```ts
// At start of useEffect:
head.current = null;

// Inside persist:
const saved = await saveRevision(doc, head.current, current);
if (lease.current === current) head.current = saved;
```

**Unit case:**
1. Acquire a writer lease for `'case-a'`, start `persist(docA)` with a deferred `saveRevision`, then rerender with `caseId = 'case-b'` where `storedHead('case-b')` resolves to `{ revision: 3, digest: 'hash-b' }`. Resolve `saveRevision` for `'case-a'` with `{ revision: 1, digest: 'hash-a' }`, then call `persist(docB)` for `'case-b'` and assert `saveRevision` receives `expected = { revision: 3, digest: 'hash-b' }` (not `'hash-a'`).

---

#### 4. Portable revision lineage: `makeCase` early-return ignores `caseId` and build version metadata (`src/persistence/case-file.ts`)
- **Defect:** In `makeCase(base, journal, source, caseId, previous?)`:
  ```ts
  if (previous && previous.basis.basisDigest === basis.basisDigest && previous.decisionSetDigest === decisionSetDigest
      && previous.basis.app.build === currentBuild.build) return previous;
  ```
  - If `previous.caseId !== caseId` (e.g., saving an imported/portable `CaseDocument` under a new `caseId`), `makeCase` returns `previous` with the old `previous.caseId` instead of generating a new document for `caseId`. Even when decisions change, `revision: (previous?.revision ?? 0) + 1` carries over the prior `caseId`'s revision sequence.
  - The fast-path guard checks `previous.basis.app.build === currentBuild.build` but omits `previous.basis.app.version === currentBuild.version` and `previous.basis.rulesVersion === reviewRulesVersion`, even though `replayRelease` requires both `build` and `version` to match.

**Safe fix (`src/persistence/case-file.ts`):**
Only treat `previous` as the same portable lineage when `previous.caseId === caseId`, and include `version` and `rulesVersion` in the reuse guard:

```ts
const sameLineage = previous && previous.caseId === caseId ? previous : undefined;
if (sameLineage && sameLineage.basis.basisDigest === basis.basisDigest
    && sameLineage.decisionSetDigest === decisionSetDigest
    && sameLineage.basis.app.build === currentBuild.build
    && sameLineage.basis.app.version === currentBuild.version
    && sameLineage.basis.rulesVersion === reviewRulesVersion) {
  return sameLineage;
}
const fields: Omit<CaseDocument, 'caseDigest'> = {
  schema: 'lastcopy.case/1', caseId, revision: (sameLineage?.revision ?? 0) + 1,
  updatedAt: new Date().toISOString(), basis, journal, decisionSetDigest,
  excerpts: citedExcerpts(base, journal, sameLineage?.excerpts ?? []),
};
```

**Unit cases:**
1. Call `makeCase(base, journal, source, 'case-new', previousDoc)` where `previousDoc.caseId === 'case-old'` and `basisDigest` / `decisionSetDigest` match. Assert the returned document has `caseId === 'case-new'`, `revision === 1`, and a recomputed `caseDigest`.
2. Call `makeCase` with `previousDoc.caseId === 'case-same'` and matching digests, but `previousDoc.basis.rulesVersion !== reviewRulesVersion` (or `app.version !== currentBuild.version`). Assert a new revision (`previousDoc.revision + 1`) is emitted with the current `rulesVersion` and `app.version`.

---

#### 5. Hash-bound integrity: duplicate `code/subject` report explanations in `verifySummary` and empty `locators` check in `validateRecordBindings` (`src/verify/integrity.ts`)
- **Defect (`verifySummary`):**
  ```ts
  const explanations = issues.filter((issue) => issue.role === 'report' && issue.state === 'resolved' && differences.has(issue.code + '/' + issue.subject));
  const explained = explanations.length;
  const state = comparison.state === 'discrepant' && !comparison.pending.length && explained === differences.size ? 'explained' : comparison.state;
  ```
  `explanations.length` counts issue rows rather than distinct `code + '/' + subject` pairs. If `exceptions.jsonl` has two resolved `report` issues with distinct `issueKey`s for the same `code/subject`, `explanations.length` can equal `differences.size` while another difference in `differences` remains unexplained, allowing `'explained'` state to pass verification.
- **Defect (`validateRecordBindings`):**
  `row.locators[0].role` is dereferenced without checking `row.locators.length > 0`, so a record with an empty `locators` array throws an uncaught `TypeError` instead of failing via `requireValue`.

**Safe fix (`src/verify/integrity.ts`):**
- Deduplicate explained differences by `code + '/' + subject` before comparing against `differences.size`:
  ```ts
  const explainedKeys = new Set(explanations.map((issue) => issue.code + '/' + issue.subject));
  const explained = explainedKeys.size;
  ```
- Guard `row.locators.length > 0` in `validateRecordBindings`:
  ```ts
  requireValue(row.locators.length > 0 && row.key === role + ':' + (index + 1) && row.locators[0].role === role
    && row.locators[0].recordOrdinal === index + 1 && ..., role + ' record has a mismatched locator or decision reference.');
  ```

**Unit cases:**
1. Construct a release with two distinct control differences (`D1`, `D2`), two resolved `report` issues in `exceptions.jsonl` (with distinct `issueKey`s) both targeting `D1` and none targeting `D2`, and `manifest.comparison.state = 'explained'`. Assert `verifyReleaseFiles` rejects with `'manifest.json control comparison differs from the typed records.'`.
2. Construct `catalogue.jsonl` with a row having `locators: []` (with matching `outputs` SHA-256 and `businessDigest`). Assert `verifyReleaseFiles` rejects with the `requireValue` error (`'catalogue record has a mismatched locator or decision reference.'`) rather than a `TypeError`.
