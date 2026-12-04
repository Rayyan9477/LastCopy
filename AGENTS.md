# Last Copy working instructions

Last Copy is a Kiroween 2026 Resurrection entry: a browser-local workbench that reads a retired tool library's DBF archive, reconciles it with the legacy printed loans report and exports a reviewed loan register with explicit holds.

## Before each task

Read [HANDOFF.md](HANDOFF.md), then your task's brief in [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md) and the contracts it names. [DATA-FLOW.md](DATA-FLOW.md) owns entities, codes and labels; [FIXTURES.md](FIXTURES.md) owns expected answers; [ARCHITECTURE.md](ARCHITECTURE.md) owns format profiles. Inspect the working tree and existing changes before editing, and work only inside this project directory. A task is done when every pass/fail check in its brief is met and logged.

## Invariants

Code, tests, fixtures and copy all hold these:

- Originals stay read-only, and every derived value traces to a source locator.
- A deletion flag is evidence about the file; a recorded return is evidence about the loan. Deleted rows stay held until an explicit decision or a recorded policy decision.
- Blank, null, malformed and unknown stay distinct value states. A value counts as empty only under a convention the confirmed mapping establishes.
- Release labels come from the derivation table in DATA-FLOW.md. A matching total alone never raises a label.
- Control date, cutover date and report scope are visible before any comparison.
- Each release binds its exact sources, basis and decisions through its manifest.
- User files stay in the browser. Claims about privacy, recovery and reconciliation cite a measured test.
- Fixtures are original and synthetic unless the user supplies representative records with permission.

## Answer key

`fixtures/**/ledger/` and every `expected*.json` form the answer key. The user signs it off before parser code exists. Change implementation code to match the answer key. When you have evidence the answer key is wrong, record the bytes and reasoning in `docs/proof/open-issues.md` and wait for the user's sign-off.

## Tool roles

The early archive milestones used Codex and AGY while Kiro was deferred. Observed Kiro CLI work began on December 1 with the replay receipt. For new Kiro implementation, keep the requirements, design and tasks in `.kiro/specs/` before editing source, and record actual hook and test execution. Use a different tool to verify the result. Consultant output stays advisory until CONSULTATION.md records a disposition. The historical plan and actual tool history are recorded separately. [Kiro evidence](docs/proof/kiro.md)

## Evidence

Log every work session in `docs/proof/build-log.md`: date, tool and surface, task ID, spec, files changed, checks run and results. End each commit message with a `Built-with:` trailer naming the tool. Record open issues with their evidence in `docs/proof/open-issues.md`.

## Boundaries

Local work only. Deployment, publication, GitHub pushes, account changes, credit requests, financial actions and uploads of user data each need the user's explicit go-ahead in the current session. Disclose pre-existing dependencies, and re-verify the official rules before submission.
