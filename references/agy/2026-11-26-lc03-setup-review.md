# LC-03 AGY setup review

AGY CLI conversation `e0a9a668-0265-4f2f-972e-88ba1b5997cb` returned SUCCESS after 73.7704662 seconds. The request supplied the exact source excerpts for report loading, readiness and the React setup state in a fresh scratch directory. No fixture or user data was supplied.

## Response

Here are the confirmed defects found in the provided excerpts, ordered by impact.

### 1. Missing/unconfirmed memo pairing never blocks mapping confirmation or setup readiness
* **Where:** `problems`, `confirmMappings`, `confirmPairing`, and `prepare` in `src/ui/setup/use-setup.ts`; `comparisonReadiness` in `src/domain/setup.ts`
* **Failure:** `SourceSlot.pairing` (`PairingConfirmation`) is set by `confirmPairing` and cleared by `setSource`/`readArchive`, but nothing validates it before advancing. Neither `problems`, `confirmMappings()`, `comparisonReadiness()`, nor `prepare()` checks whether a loaded table with a companion memo (`result.adapter.memo` or attached `companions`) has a `pairing` bound to the current `result.sourceSha256` and `memo.sourceSha256`.
* **Reproduction:**
  1. Attach a `.dbf` table and `.dbt`/`.fpt` companion in `slots.catalogue` or `slots.loans` and run `openArchive()`.
  2. Skip `confirmPairing(...)` so `slots[role].pairing` stays `undefined`.
  3. Complete `mappings`, `scope`, and `control` (or `sourceOnly`), then call `confirmMappings()` and `prepare()`.
  4. `problems` is `[]`, `readiness.ready` is `true`, and `prepared` becomes `true` without a source-bound memo confirmation.

### 2. Demo mode pollutes shared `SavedMappings` and is not isolated on reset
* **Where:** `useSetup(demo, saved)` — `readArchive`, `confirmMappings`, and `useEffect(..., [])` in `src/ui/setup/use-setup.ts`
* **Failure:**
  * `confirmMappings()` writes `saved.set(key(role, mapping.schemaFingerprint), mapping)` even when `demo` is `true`, and `readArchive()` reads `saved.get(key(role, result.schemaFingerprint))` in both demo and non-demo modes.
  * `useEffect` uses an empty dependency array (`[]`), so toggling `demo` or resetting demo without remounting does not reset `slots`, `mappings`, `scope`, `actor`, or `report`.
* **Reproduction:**
  1. Run `useSetup(true, saved)` in demo mode (`suggestedMapping` seeds `codePage: 'cp850'` and `noRecordedReturn: { blank: true, ... }`) and call `confirmMappings()`.
  2. Start a non-demo case (`useSetup(false, saved)`) with the same `saved` map and open a table that shares a `schemaFingerprint` with the demo table.
  3. `readArchive` restores the demo mapping from `saved` and adds the role to `reused` instead of keeping demo state isolated.

### 3. Untrimmed `reportScope.branch` causes false scope-mismatch handoffs
* **Where:** `comparisonReadiness` in `src/domain/setup.ts`
* **Failure:** `scopeComparison` compares `reportScope.branch === scope.branch.trim()`. `scope.branch` is trimmed, but `reportScope.branch` is not, so leading/trailing whitespace in the printed report branch produces `scopeComparison: 'different'` even when the branch names match.
* **Reproduction:**
  1. Confirm `scope` with `{ branch: 'MAIN', controlDate: '2026-04-18', cutoverDate: '2026-04-18' }`.
  2. Set and confirm `reportScope` with `{ branch: 'MAIN ', controlDate: '2026-04-18' }`.
  3. `comparisonReadiness` returns `{ ready: true, scopeComparison: 'different' }` instead of `'equal'`, triggering an unintended scope-mismatch handoff (while legitimate mismatches should still produce `'different'`).

### 4. Demo `cedarStreetFiles` resolution can overwrite user-selected sources and report
* **Where:** `useEffect` in `src/ui/setup/use-setup.ts`
* **Failure:** When `demo` is `true`, `useEffect` awaits `cedarStreetFiles(controller.signal)` and then unconditionally calls `setSlots(selection)`, `readArchive(selection)`, and `attachReport(files.report)`. Calling `setSource` or `attachReport` before `cedarStreetFiles` resolves does not abort `controller`, so the demo load overwrites the user's selections when it resolves.
* **Reproduction:**
  1. Mount `useSetup(true, saved)` while `cedarStreetFiles` is still pending.
  2. Call `setSource('catalogue', { table: userFile })` and `attachReport(userReport)`.
  3. When `cedarStreetFiles` resolves, it replaces `slots` with the demo files and calls `attachReport(files.report)`, aborting and replacing `userReport`.

### 5. Silent `confirmPairing` no-op on missing `actor` and stale `reused` flag after editing
* **Where:** `confirmPairing` and `setMapping` in `src/ui/setup/use-setup.ts`
* **Failure:**
  * `confirmPairing` returns early without calling `setError(...)` when `!actor.trim()`, `memo.pairing !== 'structurally-consistent'`, or `checked.sourceSha256 !== memo.sourceSha256`, giving the user no feedback why confirmation did not take effect.
  * `setMapping` clears `mappingConfirmed` and `prepared`, but leaves `mapping.role` in `reused`, so a mapping restored by `schemaFingerprint` continues to report as reused after manual edits.
* **Reproduction:**
  1. In a non-demo case (`actor` starts as `''`), open a table with a `structurally-consistent` memo and call `confirmPairing('catalogue', locator)`.
  2. `slots.catalogue.pairing` remains `undefined` and `error` stays `''`.

### Preserved behavior to keep intact
* **Source-only option:** `markSourceOnly(true)` sets `control` to `{ kind: 'source-only' }`, which `comparisonReadiness` accepts with `scopeComparison: 'source-only'` without requiring a report or `reportScope`.
* **Scope-mismatch handoff:** `comparisonReadiness` does not push an error to `reasons` when `scopeComparison === 'different'`, allowing `ready: true` to hand off a confirmed scope mismatch downstream.

## Codex disposition

- Normalize both scope branch strings before comparing. Added a regression for surrounding whitespace.
- Abort the pending demo seed as soon as a user changes sources or attaches a report. Preserve existing slot confirmations when an unrelated table finishes reading.
- Clear the saved-mapping indicator on manual edits and explain why a pairing confirmation is unavailable.
- Keep unconfirmed or missing memo coverage explicit. LC-03 can prepare the scalar inputs for comparison. LC-04 owns the mandatory pairing rule for decisions that cite a memo.
- Confirmed that the App passes separate mapping registries to local and demo workspaces and remounts the demo on reset. The hook-level shared-registry reproduction does not occur in the UI.
