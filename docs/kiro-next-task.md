# Replay receipt assignment for Kiro

The owner confirmed CLI sign-in on December 1, 2026, and Kiro CLI executed the assignment below. [Spec](../.kiro/specs/replay-receipt/tasks.md) · [Kiro use](proof/kiro.md) · [Verification](proof/gates/lc-07-replay-receipt.md)

## Paste into Kiro

Read `AGENTS.md`, `HANDOFF.md`, `DATA-FLOW.md`, `src/ui/verify/verify-workspace.tsx`, `src/verify/` and `tests/e2e/release.mjs`. Create a feature spec under `.kiro/specs/` for a **downloadable replay receipt**. Write requirements, design and tasks before editing code. Keep the receipt separate from the release format and the existing build-bound demo.

Implement a local JSON download that appears only after successful replay with the exact original files. The receipt should identify the verified release ID, app build, source roles and SHA-256 hashes, replayed business digest, and held loan IDs with their recorded next actions. Omit borrower references, personal reviewer information, source filenames where unnecessary, and raw archive or memo bytes. Make the receipt accessible from the verification screen. Show its result as verification evidence, without representing it as a signature or authority to migrate.

Acceptance checks:

- Fresh, failed, stale or integrity-only verification offers no successful replay receipt. Changing the release, expected release ID or any chosen original immediately invalidates the previous receipt.
- Cedar Street replay yields the expected build and digest and preserves `L-1020` with `Shelf check T-099.`. The receipt records all original source roles without copying their contents.
- Generated or table-driven cases cover successful replay, changed inputs and held/cleared outcomes for both supported memo profiles. A repeated identical replay produces the same receipt content if the design omits wall-clock time.
- Source fixtures and the approved answer key remain unchanged. Keep browser-local processing, verify the no-network check, and run the existing tests. Create no Git commit, upload or publication.
- Add techniques and results to `docs/proof/kiro.md` using the real tool, scope, tests and limitations. Record hooks, steering or generated counterexamples only when actually exercised.

After Kiro completes the task, Codex verifies the result and remeasures the build. AGY reviews the result and the judge-facing write-up.
