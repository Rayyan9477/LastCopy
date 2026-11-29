# Last Copy handoff

Status 2026-11-27: LC-06 UI and automated verification are complete. LC-07 local baseline, submission materials and the NVDA walkthrough are recorded. The local follow-up fixed stale verification status and mirrored report intake. The owner-run viewer check is pending. The user reports Git is initialized and has deferred commits, Kiro use and publication. See the [LC-06 gate](docs/proof/gates/lc-06.md) and [LC-07 local gate](docs/proof/gates/lc-07-local.md).

## Product decision

A tool-library custodian needs a defensible opening balance for a new system: which tools are out, who has them, and why each answer holds. Last Copy reads the retired system's DBF archive, compares it with the last printed loans report, and exports a register in which each accepted loan cites its source row and its corroboration, and each doubtful loan is held with a next physical action.

The differentiator is **18 = 18. Not done.** A converter recovers cells and a spreadsheet produces a total. Last Copy shows that the old report agreed only because it shared the old system's blind spot, keeps the orphan loan held, and prints the shelf check that settles it.

## Decisions recorded

| ID | Decision | Basis |
|---|---|---|
| D1 | The user performs the Kiro account actions below. LC-01 fixture work may continue under the documented fallback while access is pending. | Review 2026-11-25 and current execution |
| D2 | Codex CLI and AGY CLI implement. Kiro is the spec, steering, hook and property-test surface, and executes at least one milestone's spec tasks end to end (Kiro floor in IMPLEMENTATION-PLAN.md). | User instruction 2026-11-25; Kiro floor added to satisfy the contest rules, **user to confirm** |
| D3 | Profile B is bounded Visual FoxPro (version byte 0x30) with FPT memos; fallback B2 is FoxPro 2.x (0xF5). | Review default |
| D4 | The loan register carries an opaque borrowerRef; fixtures use fictional member numbers. | Review default |
| D5 | The Cedar Street report lists all 18 open loans plus a total; variant V1 is aggregate-only. | Review default |
| D6 | Requirements LC-R03 to LC-R10 revised and LC-R11 (verification sheet) added. | Review default |
| D7 | The case file is the portable review state; IndexedDB holds only an autosave copy of it. | Review default |
| D8 | Schedule re-baselined with a freeze at Dec 4 12:00 PKT. Bonus entries (blog, social post) need separate authorization. | Review default |
| D9 | MIT license for code and original fixtures unless the user picks another OSI license before publication. | Planning default |

On 2026-11-25 the user approved applying the review. "Review default" rows follow its recommendations; the user can override any of them before the milestone that consumes it.

## Deferred contest setup

The user deferred this setup on 2026-11-26. The following contest actions apply when that work resumes.

1. **Kiro sign-in.** Sign in to Kiro IDE and Kiro CLI. Record in `docs/proof/kiro.md` the date, surfaces, sign-in route, available models and credit balance, without account identifiers. The Kiro FAQ's paid-plan billing-country list did not include Pakistan on 2026-11-25, so the free tier plus hackathon credits may be the only route.
2. **Credit request.** Join Kiroween on Devpost. Copy your Kiro User ID from the Usage dashboard. The credit form asks for the Devpost account email, Devpost profile URL, Kiro User ID or associated AWS account ID, and 2–3 project sentences naming Resurrection. Submit by Dec 1 noon Pacific (Dec 2, 01:00 PKT). Use an exact government-ID name on the Devpost profile, then complete the Didit photo ID and live selfie from the approval email. Allow up to 48 business hours for initial review and up to three business days after the ID check for the code. Sign in to the intended Kiro account before opening the emailed redemption URL by Dec 4, then confirm the kiroween entry in Usage. [Official credit guide](https://kiroween.devpost.com/details/credit-info) · [Request form](https://forms.gle/ykuadfNyNdWdbJfH9) · [Kiro Usage](https://app.kiro.dev/account/usage)
3. **Confirm the Kiro portion of D2.** The user confirmed Codex and AGY CLI for execution. The proposed split gives Kiro the complete Profile A adapter spec while AGY implements Profile B and worker tasks.
The user approved the 69-file answer-key checksum before LC-02 parser work. The exact approval is in [the build log](docs/proof/build-log.md). Contest evidence remains open while Kiro is deferred.

## Tool roles

| Tool | Role |
|---|---|
| Kiro IDE | Specs (requirements, design, tasks), property-based tests (an IDE-only feature), hooks, Kiro-floor task execution |
| Kiro CLI | Specs, steering, hooks and task execution from the terminal |
| Codex CLI | Implements tasks from their Kiro spec, test-first; reviews gates that AGY built |
| AGY CLI | Implements tasks from their Kiro spec, test-first; reviews gates that Codex built; sanitized-brief consultant at the consultation points in IMPLEMENTATION-PLAN.md |
| Claude Code | Planning owner; gate review on request |

## What the demo proves

Open the Cedar Street fixture and trace a row to its source bytes. Resolve an alias and a duplicate with report-line evidence and watch the accepted count move from 16 to 18 against a report total of 18. The orphan loan stays held even though the totals agree. The app explains why the old report omitted it, prints the shelf-check sheet, and exports a release labelled *Reviewed with holds* whose manifest binds sources, basis and decisions. Changing one source byte stales exactly the decision that relied on it, and replay verifies the release. Planned outcome: 18 accepted open, 3 historical, 2 excluded, 1 held. These are fixture targets; real-archive impact needs separate evidence.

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
| Kiro sign-in, models and credits from the user's region | Human actions, LC-01 A |
| Windows-native Firefox | Direct and Playwright startup retests exited before navigation. Ubuntu/WSL Firefox passed both worker profiles and Cedar Street replay. [LC-07 local gate](docs/proof/gates/lc-07-local.md) |
| Independent hero timing | Three uncoached people still need to complete the [viewer test](docs/proof/viewer-test.md). The [NVDA walkthrough](docs/proof/accessibility.md#windows-screen-reader-walkthrough) passed 11 checkpoints. |
| Counterbalanced participant baseline | [Protocol and score sheet](docs/proof/participant-baseline.md) ready. The builder comparison is recorded in [results](docs/proof/results.md). |
| Deployment, clean-profile live verification, public repository, public video and Devpost filing | See the [owner launch checklist](docs/launch-checklist.md) for access, approvals and actual Kiro evidence. |




The [native browser retest](docs/proof/gates/lc-07-native-browser.md) records the Windows Firefox startup results and the NVDA foreground handoff for a full latest-build rerun.

The [LC-07 closeout](docs/proof/gates/lc-07-closeout.md) records full Visual FoxPro portability, the refreshed local recording, and the remaining human and Windows runtime checks. The permitted builder baseline is complete.
