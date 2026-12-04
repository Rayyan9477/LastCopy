# Last Copy handoff

Status 2026-12-05. Setup and save controls retain keyboard focus, operators can lift precautionary overrides, and release verification checks issue coverage and recorded holds. Both browser engines replayed Cedar Street with 18 accepted and L-1020 held for a shelf check of T-099. [Current verification](docs/proof/gates/lc-07-dec5-pdf-sample.md) · [Accessibility evidence](docs/proof/accessibility.md)

## Product decision

A tool-library custodian needs a defensible opening balance for a new system: which tools are out, who has them, and why each answer holds. Last Copy reads the retired system's DBF archive, compares it with the last printed loans report, and exports a register in which each accepted loan cites its source row and its corroboration, and each doubtful loan is held with a next physical action.

The differentiator is **18 = 18. Not done.** A converter recovers cells and a spreadsheet produces a total. Last Copy shows that the old report agreed only because it shared the old system's blind spot, keeps the orphan loan held, and prints the shelf check that settles it.

## Decisions recorded

| ID | Decision | Basis |
|---|---|---|
| D1 | Closed. Owner confirmed Kiro CLI sign-in on December 1; CLI development proceeded from the replay receipt onward. | [Kiro record](docs/proof/kiro.md) |
| D2 | Original target assigned Kiro spec, steering, hooks and property tests. Actual CLI work began December 1 and the December 2 reliability batch used Kiro authoring, Codex verification and AGY review. | [Kiro record](docs/proof/kiro.md) |
| D3 | Profile B is bounded Visual FoxPro (version byte 0x30) with FPT memos; fallback B2 is FoxPro 2.x (0xF5). | Review default |
| D4 | The loan register carries an opaque borrowerRef; fixtures use fictional member numbers. | Review default |
| D5 | The Cedar Street report lists all 18 open loans plus a total; variant V1 is aggregate-only. | Review default |
| D6 | Requirements LC-R03 to LC-R10 revised and LC-R11 (verification sheet) added. | Review default |
| D7 | The case file is the portable review state; IndexedDB holds only an autosave copy of it. | Review default |
| D8 | The owner froze the measured build `8b7b4305` locally, and the follow-up NVDA run passed on those exact assets. Bonus entries (blog, social post) need separate authorization. | Review default |
| D9 | MIT license for code and original fixtures unless the user picks another OSI license before publication. | Planning default |

On 2026-11-25 the user approved applying the review. "Review default" rows follow its recommendations; the user can override any of them before the milestone that consumes it.

## Contest setup history

The owner deferred Kiro during the first development milestones, then confirmed CLI sign-in on December 1. The observed Kiro contributions started with the replay receipt and expanded to the evidence checker and release hardening. The owner approved the 69-file answer-key checksum before LC-02 parser work. [Kiro evidence](docs/proof/kiro.md) · [Approval record](docs/proof/build-log.md)

## Tool roles

| Tool | Role |
|---|---|
| Kiro IDE | Planned, not used |
| Kiro CLI | Specs in `.kiro/specs/`, steering (`.kiro/steering/`), hooks (`.kiro/hooks/`), fast-check properties, and task execution from the terminal |
| Codex CLI | Implemented LC-01 to LC-06 (without Kiro specs) and verification/hardening passes; reviews gates that Antigravity (AGY) built |
| Antigravity (AGY) | Implemented UI/intake and documentation tasks; reviews gates that Codex built; sanitized-brief consultant at the consultation points in IMPLEMENTATION-PLAN.md |
| Claude Code | Planning owner; gate review on request |
| Copilot SDK | Repository hygiene (Nov 29) |

## What the demo proves

Open the Cedar Street fixture and trace a row to its source bytes. Resolve an alias and a duplicate with report-line evidence and watch the accepted count move from 16 to 18 against a report total of 18. The orphan loan stays held even though the totals agree. The app explains why the old report omitted it, prints the shelf-check sheet, and exports a release labelled *Reviewed with holds* whose manifest binds sources, basis and decisions. Changing one source byte stales exactly the decision that relied on it, and replay verifies the release. The measured synthetic run ended with 18 accepted open, 3 historical, 2 excluded and 1 held. Real-archive impact needs separate evidence.

## Read in this order

1. [AGENTS.md](AGENTS.md): invariants, answer-key rule, tool roles, evidence.
2. [PRODUCT.md](PRODUCT.md): audience, requirements, success measures, judging map.
3. [FIXTURES.md](FIXTURES.md): the answer key and how it is produced independently of the parser.
4. [ARCHITECTURE.md](ARCHITECTURE.md) and [DATA-FLOW.md](DATA-FLOW.md): components and contracts.
5. [WORKFLOWS.md](WORKFLOWS.md) and [DESIGN.md](DESIGN.md): journey, states and treatments.
6. [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md): milestones, task briefs and checks.
7. [CONSULTATION.md](CONSULTATION.md): AGY consultations. `references/agy/` keeps raw briefs and responses for provenance only.

## Live checks still open

| Check | Owner task |
|---|---|
| Firefox | Native Windows startup retests exited before navigation. WSL Firefox passed both memo profiles and Cedar Street replay on the measured build. [Firefox and replay evidence](docs/proof/gates/lc-07-dec5-pdf-sample.md) |
| Independent hero timing | Deferred. The [viewer protocol](docs/proof/viewer-test.md) is ready. The [accessibility record](docs/proof/accessibility.md) tracks the latest NVDA walkthrough and current build checks. |
| Counterbalanced participant baseline | [Protocol and score sheet](docs/proof/participant-baseline.md) ready. The builder comparison is recorded in [results](docs/proof/results.md). |
| Deployment, clean-profile live verification, public repository, public video and Devpost filing | See the [owner launch checklist](docs/launch-checklist.md) for access, approvals and actual Kiro evidence. |
