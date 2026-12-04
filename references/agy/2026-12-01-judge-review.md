# AGY review of the Last Copy judging path

2026-12-01 · Conversation `a624b1b0-ed95-41f6-99c2-5ce9d642f5e4` · SUCCESS. AGY received a synthetic summary and reviewed the judging criteria and walkthrough.

Codex kept the existing 16-to-18 and replay tests, reviewed the stale decision and print behavior separately, and added the V2-O4 comparison to the recorded demonstration. Actual Kiro work and public links remain open.

## AGY response

**Impact & Novelty:** Strong archival premise—byte-preserving DBF/memo recovery with operator holds and hash-manifest replay directly addresses real data-loss risk. Proof that equal totals miss four fixture-level row errors is a compelling differentiator.

**Design:** Reconciling 18 matched rows and holding one orphan for a shelf check—while full fresh review moves 16 to 18—shows disciplined, auditable state transitions.

**Presentation:** Opening the 86s captioned video on the hold immediately hooks judges on the core problem. Next, show the hash-manifest replay and the four row-level errors hidden by equal totals.

**Actual Kiro (Highest Priority):** Actual Kiro development and public deliverables are pending—ship real Kiro-built artifacts, specs, and public repo/demo links before submission.

**Test Move:** Add an automated end-to-end test asserting the 16→18 review transition and manifest replay.

