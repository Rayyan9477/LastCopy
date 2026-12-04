# AGY review of the remaining local LC-07 work

2026-11-27 · Conversation `ada3a3bc-cb7b-4bb8-91d8-538c288121d3` · SUCCESS. A synthetic brief was sent from a scratch folder. No archive or participant data was included.

Codex used the review to separate native Windows Firefox launch from WSL runtime proof, exercise invalid-input rejection and retry, and prepare the participant baseline protocol. The ten-second check keeps one neutral prompt to avoid naming what viewers are supposed to notice. Browser peak memory is still unmeasured. No participant results are claimed.

## AGY response

Read-only review of the four local follow-ups, limited to criteria that materially affect local release readiness. Because no filesystem or tools were invoked, no claims are made about current code or prior test logs beyond the facts in your prompt.

---

### 1. Windows-Native Playwright Firefox Retest

Running Ubuntu/WSL Firefox or headless Chromium does not verify the Windows-native Firefox execution path, which previously exited before navigation.

**Evidence Gates**
- **Stage 1 — Launch & navigation isolation:** Pass only when native Windows Firefox launches, creates a browser context, navigates to the local app URL, and reaches interactive readiness without pre-navigation crash, silent retry fallback, or `skip`. Log pre-navigation exits as host/runtime failures distinct from app failures.
- **Stage 2 — DBF worker parse / cancel / retry (both profiles):** Verify inside Windows-native Firefox across **both** DBF/memo profiles:
  - Normal parse finishes and populates UI rows/diagnostics.
  - Mid-parse **cancel** aborts active work and leaves the UI/worker idle (no late worker messages overwriting UI state after cancel).
  - Immediate **in-session retry** (without reloading the tab) on the same or alternate profile completes cleanly.
- **Stage 3 — Cedar Street reopen / replay:** Save a completed Cedar Street release, close the page/context (preserving profile storage) or perform a hard reload, reopen the saved release, and verify deterministic replay produces identical manifest bindings, holds, and row dispositions.

**False-Positive Traps**
- **Cross-environment masking:** Counting WSL Firefox or Windows Chromium passes as Windows-native Firefox coverage.
- **Hidden pre-navigation exit:** Test harness marks a crashed pre-navigation browser start as skipped or falls back to a different browser project.
- **Cosmetic cancel:** UI hides the spinner on cancel while the worker keeps parsing in the background and either mutates subsequent retry state or leaves worker/blob handles leaked.
- **Single-profile assumption:** Exercising cancel/retry on one profile and assuming the second profile's memo/codepage path handles abort and retry identically.
- **In-memory "reopen":** Resetting client-side state instead of destroying the JS runtime context to prove Firefox persistence/rehydration.

---

### 2. Optional Browser Memory Probe (Worker -> UI)

For a Web Worker returning parsed rows to the UI, peak memory occurs during concurrent residency and `postMessage` cloning, whereas retained memory is what remains live after worker cleanup and GC settle.

**Evidence Gates**
- **Source-identical synthetic inputs:** Probe using genuine multi-table synthetic binary DBF + memo files (matching real header lengths, memo block pointers, deletion bytes, mixed text density, and table count—not pre-built JS arrays or zero-filled dummy rows). Record exact table count, row counts, raw DBF bytes, and raw memo bytes.
- **Simple worker + UI measurements (separating peak vs. retained):**
  1. **Baseline retained:** Idle app memory after initial load and GC settle.
  2. **Worker peak:** Memory inside the worker at parse completion immediately *before* `postMessage` and before releasing raw `ArrayBuffer`s / scratch arrays.
  3. **Transfer / UI peak:** Main-thread memory immediately upon receiving `postMessage` rows and materializing UI/reconciliation state (while structured-clone buffers and multi-table inputs coexist; in Chromium, `performance.measureUserAgentSpecificMemory()` under cross-origin isolation `COOP`/`COEP` or CDP target metrics can cross-check combined main + worker bytes).
  4. **Post-GC retained:** Memory on both UI and worker after releasing raw source buffers / resetting worker scratch and allowing GC settle (via Chromium CDP `HeapProfiler.collectGarbage` + heap snapshot or `usedJSHeapSize`).
  5. **Repeat-cycle leak check:** Repeat `parse -> cancel -> parse` and `parse -> replace tables` multiple times; post-GC retained memory must plateau within a tight noise band rather than climbing linearly per cycle.
- **Stated multi-table bounds:** Pre-define explicit ceilings for loading the full multi-table set simultaneously—covering combined raw source MB, peak worker + UI clone spike, steady-state retained UI memory, and post-retry retained delta—tagged by browser engine (Chromium metrics vs. Firefox runtime behavior, since `performance.memory` is Chromium-only).

**False-Positive Traps**
- **Main-thread-only `performance.memory`:** Blind to the Web Worker's heap and `ArrayBuffer` footprint, and unavailable in Firefox.
- **Post-parse-only sampling:** Misses the ~2x structured-clone peak when worker rows and cloned UI rows exist simultaneously.
- **Confusing `totalJSHeapSize` / OS RSS with retained memory:** Allocator high-water marks stay elevated after transient buffers are freed; conversely, sampling *after* GC under-reports peak OOM risk.
- **Single-table linear extrapolation:** Ignores multi-table join/reconciliation structures, memo indexes, and concurrent table buffers.
- **Stale object URL / worker retention:** Single-run bounds pass while repeated cancel/retry cycles leak detached row arrays or buffers.

---

### 3. Independent Human Tests (Unrun Protocol & Scoring)

No participant outcomes or speedup claims are asserted here; both checks require clean isolation from developer coaching and strict separation of accuracy from time.

#### A. 10-Second Screenshot Comprehension Test (3 Uncoached Viewers)
**Evidence Gates**
- **Participants & exposure:** 3 independent viewers unfamiliar with the app UI or test script. Display a realistic full-viewport screenshot (no cropped zoom) for **10 seconds**, then hide it and capture answers immediately.
- **Neutral prompts (no leading hints):**
  1. *"What comparison or match count is shown on this screen, and what was it matched against?"*
  2. *"Are all items ready to clear, or are any blocked/held? If any are held, what indicates that?"*
  3. *"Based only on what you saw, what physical or follow-up check, if any, must happen outside the software?"*
- **Scoring rubric:** Score each viewer independently (`Recognized` / `Missed` / `Misread`) across all three targets: **(1) 18 printed-report matches**, **(2) held loan presence/distinction**, and **(3) physical shelf check action**. All three targets must be reliably recognized without coaching; any viewer misreading "18 printed matches" as "18 cleared/safe loans" is a blocking comprehension failure.

**False-Positive Traps**
- **Prompt leakage:** Asking *"Where is the physical shelf check?"* or *"Why is the loan held?"* gives away the answer.
- **Insider or repeat viewers:** Re-testing the same 3 people after explaining defects invalidates uncoached status.
- **Total-blindness masking:** Viewer recalls the number `18` correctly while failing to see that holds/shelf checks still block release.

#### B. Optional Counterbalanced Baseline (Excel DBF/Report vs. Workbench)
**Evidence Gates**
- **Counterbalanced design:** Use two structurally mirrored synthetic cases (**Case A**, **Case B**) matched on table/row count, deleted flags, malformed/blank fields, memo anomalies, printed discrepancies, and required holds, with distinct IDs/dates. Split participants evenly across tool order and case pairing (`Excel-first` vs. `Workbench-first`; `Case A` vs. `Case B` per tool).
- **Neutral participant instructions (identical across arms):**
  > *"You are given a legacy archive extract and a printed independent loans report for the same cutover date. Produce a reviewed disposition list identifying which records match the printed report, which must be held or require a physical shelf check, and the basis for each decision. Always record the exact source record identifier from the archive. If any field or byte appears unreadable, truncated, or contradictory, do not guess—mark it as unverifiable/held. Work carefully; accuracy matters more than speed."*
  - Provide purely mechanical file-opening help (read-only copies in Excel; file picker in Workbench) with zero reconciliation coaching.
- **Scoring dimensions (strictly separated):**
  1. **Physical row keys:** Exact match of canonical source physical record identifier/locator per decision (table + physical record number). Renumbered spreadsheet rows or name-only matches fail keying.
  2. **Coverage:** `%` of answer-key records and injected anomalies explicitly inspected and given a disposition.
  3. **Error outcomes (disaggregated, never merged into time):** Count of **false releases / missed holds** (critical fail), **false holds / wrong basis**, and **silent acceptance of unverifiable/truncated values** (e.g., Excel dropping deleted flags, stripping leading zeros, or omitting memo links).
  4. **Active minutes (reported separately):** Active human working minutes excluding setup/breaks. **Never** divide errors into time or claim speedup from automated Playwright/script timings.

**False-Positive Traps**
- **Confounded ordering:** Always running Excel first (warmup bias) or giving the harder synthetic case to one tool.
- **Speedup from script timing:** Comparing automated browser script execution times against human Excel minutes.
- **Time-hiding fatal errors:** Treating faster completion with a missed hold or lost physical row key as acceptable.
- **Pre-scrubbed Excel inputs:** Manually fixing DBF deleted-row visibility or date formatting before handing the file to Excel hides real baseline risk, whereas omitting the printed report artificially handicaps Excel.

---

### 4. Highest-Value Non-Launch Quality Gate: Property-Fuzzed Malformed Import + Saved-State Preservation & Replay

**Proposed Gate:** **Pre-Seeded Malformed-Source Fail-Closed & Retry Gate** using `fast-check` + Playwright (headless Chromium & Firefox) against the real browser worker, UI state, and browser persistence layer.

**Execution & Evidence Gates**
1. **Seed valid prior state:** Complete and save a valid synthetic release (e.g., Cedar Street) into browser persistence, and record a snapshot of its saved manifest, source bindings/hashes, holds, and replay output.
2. **Drive targeted `fast-check` + deterministic malformed inputs through the real UI/worker:**
   - Do not fuzz only uniform random bytes (which fail trivial header checks immediately). Generate structural mutations: valid DBF header with truncated record payload, inflated record count vs. byte length, invalid record/header byte lengths, invalid deletion flag bytes (neither `0x20` nor `0x2A`), invalid codepage/UTF-8 sequences, missing memo file when memo fields exist, out-of-bounds/cyclic memo block pointers, and mismatched report/cutover inputs.
3. **Assert three strict invariants on every malformed run:**
   - **Fail closed:** Worker/UI rejects the unverifiable source or locks affected rows/release explicitly as unverifiable—**zero** silent coercion of corrupt bytes to blank/valid, **zero** cleared statuses on unverifiable records, and release export remains blocked.
   - **Prior saved state untouched:** Reloading/reopening the previously saved valid release from browser storage replays **byte-for-byte / structurally identically** to the pre-fault snapshot (manifest, decisions, holds, and basis unchanged).
   - **Clean in-session retry:** Without refreshing the page or wiping browser storage, immediately selecting a valid synthetic source clears the error/unverifiable state, completes worker parsing, and permits normal reconciliation and saved replay.

**False-Positive Traps**
- **Node/unit-only parser fuzzing:** Proves the parser throws in isolation, while the browser UI may have already cleared or partially overwritten persisted storage *before* the worker rejected.
- **Partial-read "graceful degradation":** Accepting the first N valid rows of a truncated DBF without failing closed or marking missing trailing rows/memos.
- **Dirty-write persistence:** Auto-saving incoming file metadata or partial buffers onto the active release slot before full source verification finishes.
- **Reload-required retry:** Leaving the worker pool, file input, or busy lock wedged after a malformed upload so retry only works after a hard browser refresh.
- **Shallow replay assertion:** Checking only that the prior release "opens without error" instead of diffing its full manifest, holds, and row dispositions against the pre-fault saved baseline.

