# Kiro evidence

On December 1, 2026, the owner confirmed that Kiro CLI was installed and signed in. The Usage dashboard previously showed the 4,000-credit Kiroween grant. The project verified native Windows Kiro CLI 3.8.0 by running it in the Last Copy workspace.

## Replay receipt

The first Kiro assignment was to give a custodian a compact record of the release they replayed, the originals they used and the loans that still needed action. Kiro ran its requirements-first CLI spec workflow and wrote [requirements](../../.kiro/specs/replay-receipt/requirements.md), [design](../../.kiro/specs/replay-receipt/design.md) and [tasks](../../.kiro/specs/replay-receipt/tasks.md) before the feature implementation. Kiro reported that its spec-format validator accepted all three files.

The first headless attempt lacked write approval, so it left no spec behind. The successful run approved Kiro's file read and write tools for the scoped task. The implementation stage ran as a separate CLI session.

Kiro implemented the receipt builder, attached it to the exact-source replay path, added the download and invalidation in Verify, and wrote focused Cedar Street domain tests. The receipt is constructed from the replay's typed records and serializes an explicit field allowlist. Kiro finished the scoped file changes and left verification for Codex.

Codex added browser download checks, tested closure after shelf evidence, and refreshed the build-bound proof and demo. Antigravity (AGY) reviewed the receipt contract and then the implementation. Both memo profiles reproduced identical JSON across Windows Chromium and WSL Firefox. [Implementation](../../src/verify/receipt.ts) · [Domain tests](../../tests/domain/release.test.ts) · [Verification gate](gates/lc-07-replay-receipt.md) · [AGY review](../../references/agy/2026-12-01-replay-receipt.md)

Kiro CLI later reviewed the synthetic Windows NVDA plan, emphasizing action-specific speech evidence, manifest checks and retention of incomplete attempts. Codex performed the actual run and verified the native download. [NVDA evidence](accessibility.md) · [Consultation record](../../CONSULTATION.md)

## Local judge kit

On December 2 Kiro CLI wrote a requirements, design and task spec, then implemented a Node checker for the offline Cedar Street evidence kit. It compares the measured browser records, exported release, supplied originals and receipt. Codex confirmed the actual wire fields and added exact physical row, case and journal checks. AGY independently reviewed the resulting checker. Codex ran it on the original package and seven modified copies. The measured browser build stayed byte-identical. [Kiro spec](../../.kiro/specs/judge-evidence/tasks.md) · [Checker](../../tools/proof/check-judge-evidence.mjs) · [Verification](gates/lc-07-judge-kit.md)

## Earlier work

The early archive milestones used Codex and AGY during the owner’s Kiro deferral. The targets in the original plan describe what was intended at that time. The observed Kiro work starts December 1. [Build log](build-log.md)

## Release hardening and CLI lifecycle hooks

On December 2, Kiro CLI read the independent review, wrote project steering and a hardening spec, and added fast-check and example regressions in a separate turn before editing the implementation. Codex ran the red tests first. Kiro then implemented canonical release replay, physical-row comparison, empty memo locators and date pivot alignment in the CLI. Codex independently ran the resulting suite and browser checks.

| Property | Shrunk red case | Verification |
|---|---|---|
| Replay only issues a receipt for canonical print bytes | Seed 271106. A verified in-memory view of the handoff had zero bytes. | Replay refused the differing output. The unchanged example still replayed. |
| Every eligible physical row is accounted for | Seed 271110. Two rows shared an ID, one printed line matched exactly, and the extra row had no result. | The matching ordinal was consumed and the other row flagged. The property passed with 100 trials. |

Two Kiro CLI `SessionStart` hooks completed in a December 3 workspace session. The captured Kiro operation records match the timestamped results of the 69-file inventory check and 90 focused tests. [Observed Kiro startup](kiro-hooks/2026-12-03-session-start.json) The initially configured `AgentStop` test hook had no observed execution in the headless run, so the test check moved to `SessionStart`. The recorded properties used repository fast-check tests authored through Kiro CLI. [Steering](../../.kiro/steering) · [Hooks](../../.kiro/hooks/last-copy-guards.json) · [Spec](../../.kiro/specs/release-hardening/tasks.md) · [Earlier release-hardening verification](gates/lc-07-review-hardening.md) · [Current verification](gates/lc-07-dec5-pdf-sample.md)

## Archive intake

Kiro CLI wrote the legacy-intake requirements, design and task plan before editing source. It implemented and wrote tests for PDF page rotation geometry, blank NUL-filled dBASE memo pointers, and explicit read-limit states for DBT and FPT. Codex reviewed the code, updated the older FPT cap assertions for the new behavior, ran the tests, and added the operator-facing notice for unread notes. AGY independently reviewed the PDF, memo and autosave changes. [Legacy intake spec](../../.kiro/specs/legacy-intake/tasks.md) · [Verification](gates/lc-07-product-reliability.md)

## Archive boundary follow-up

Kiro CLI authored requirements, design and tasks for the remaining archive boundaries. The headless dispatcher did not start the task list. Kiro used a separate CLI turn to implement the single-NUL dBASE header compatibility, explicit EOF tail diagnostic and consistent treatment of redundant numeric plus signs. It also authored executable capability examples and generated properties. Codex ran two regressions against the prior source, observed both fail, and verified the implementation. [Spec](../../.kiro/specs/archive-boundary-followup/tasks.md) · [Verification](gates/lc-07-product-followup.md)

## Steering, MCP, and workflow notes

- **Steering:** Four files in `.kiro/steering/` kept the approved fixture answer key, exact-byte proof rules, and workspace conventions visible in every Kiro CLI session.
- **MCP:** Not used.
- **Comparison with direct implementation prompts.** Kiro CLI wrote requirements, design and tasks before source edits for `replay-receipt`, `judge-evidence`, `release-hardening`, `legacy-intake` and `archive-boundary-followup`. In `review-round-3`, it drafted the source and tests first. Codex verified the implementation and Antigravity (AGY) reviewed it.
- **Headless task dispatcher:** An attempted headless task dispatcher run failed (recorded in [build-log.md](build-log.md)), so Kiro CLI sessions were run directly with explicit per-turn tool approvals.

## Optional catalogue branch and code-page risk

Kiro CLI authored the optional catalogue branch and code-page override changes and their targeted unit tests in a separate December 4 session. The source and test draft preceded the spec files in that session, as the task record notes. Codex verified the resulting behavior independently. [Review round 3 spec](../../.kiro/specs/review-round-3/tasks.md)

## Round-four follow-up spec

Kiro CLI drafted requirements, design and tasks for three cases where standalone integrity rejects genuine releases, recovery from a stale memo override, branch and code-page disclosures, and consistent journal validation. Kiro then authored six genuine-release regressions for Q1. Codex implemented the verifier repair, and AGY CLI independently reviewed it and ran the focused suite. Kiro then implemented Q6 memo recovery and authored the paired-profile regression checks. Codex validated recovery in both browsers and implemented Q12, Q13 and Q14. AGY CLI independently reviewed the combined patch. [Requirements](../../.kiro/specs/review-round-4/requirements.md) · [Design](../../.kiro/specs/review-round-4/design.md) · [Tasks](../../.kiro/specs/review-round-4/tasks.md)
