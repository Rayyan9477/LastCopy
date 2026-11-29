# Last Copy

**Recover the records. Show what agrees. Keep the exceptions visible.**

Kiroween 2026, Resurrection category. A community tool library has retired its old desktop lending database. Last Copy reads that archive in the browser (two DBF/memo profiles), compares it with the library's last printed loans report, and produces a reviewed loan register, catalogue and exception list. Every row cites its source bytes. Rows that cannot be defended stay held, with a printed shelf-check sheet to settle them.

**18 = 18. Not done.** In the demo the report and the register both count 18 open loans, and Last Copy still labels the release *Reviewed with holds*: one loan the old report could never see is still unaccounted for.

Status on 2026-11-27: LC-06 UI, accessibility checks and build proof are implemented. The LC-07 builder baseline, local walkthrough and submission draft are available. The recorded Cedar Street run reaches 18 accepted loans with L-1020 held. See the [LC-07 local closeout](docs/proof/gates/lc-07-closeout.md), [baseline](docs/proof/results.md), and [handoff](HANDOFF.md).

## Start here

1. [HANDOFF.md](HANDOFF.md): decisions, human actions before agents start, tool roles and reading order.
2. [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md): milestones, task briefs with pass/fail checks, schedule and submission checklist.

| Read | Use |
|---|---|
| [AGENTS.md](AGENTS.md) | Invariants and working rules for every agent |
| [PRODUCT.md](PRODUCT.md) | Audience, requirements LC-R01 to LC-R11, success measures, judging map |
| [FIXTURES.md](FIXTURES.md) | Cedar Street answer key, variants and negative fixtures |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Components, format profiles, persistence, egress and security |
| [DATA-FLOW.md](DATA-FLOW.md) | Entities, digests, rules, codes, release labels, export contract |
| [WORKFLOWS.md](WORKFLOWS.md) | Custodian journey and state contract |
| [DESIGN.md](DESIGN.md) | Workbench, treatments, states, keyboard, print |
| [CONSULTATION.md](CONSULTATION.md) | AGY consultations and dispositions |

## Repository layout

- `src/` — browser application, grouped by domain, evidence, formats, persistence, UI and workers.
- `tests/` — domain, format, browser and end-to-end checks.
- `fixtures/` — synthetic source archives and their answer key.
- `tools/` — fixture generation, baseline measurement and proof utilities.
- `docs/` — project evidence, gates, submission materials and demo assets.
- `references/` — retained consultation briefs and review responses.
- Root Markdown files — product contracts, architecture, handoff and implementation plan.
- Local/generated output — `.venv/`, `node_modules/`, `dist/`, `.playwright-cli/` and `test-results/`; new files in these folders are ignored.

## Run the local workbench

From the project root:

```powershell
npm.cmd install
npm.cmd run dev
```

Choose **Open Cedar Street demo**. Review the field mappings, confirm the case scope and printed scope, then check and confirm the control lines. **Prepare comparison** opens reconciliation. Inspect the physical rows and printed evidence, choose each outcome, preview the counts, then commit. The sample and decision history are available in the review. Use **Download case file** for a portable save or opt into browser autosave. Use **Open saved case** to reattach the exact originals and continue. **Print verification sheet** opens the current sample and shelf-check instructions. **Release** builds the typed register, exceptions, print sheets and manifest. Use **Verify release** to check the ZIP and replay it with the same originals. **Proof** lists results for builds measured by the fixture and browser suites.

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

## Verify the fixture corpus

The Cedar Street archives, reports and fixture answer key are original and synthetic. The repository license covers these fixtures and the project code. Third-party tooling licenses are recorded separately in [dependencies.md](docs/proof/dependencies.md).

From the project root in PowerShell, with Python 3.12 or later:

```powershell
python -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r tools/fixtures/requirements.txt
& .\.venv\Scripts\Activate.ps1
npm.cmd run fixtures:verify
npm.cmd run fixtures:reproduce
```

`fixtures:verify` checks the existing inputs against the ledger and checksums. `fixtures:reproduce` builds a fresh isolated copy and compares its hashes. Use `fixtures:build` to regenerate the inputs in place.

## Dates

Verified on 2026-11-25 against the [official rules](https://kiroween.devpost.com/rules).

| Event | Pacific Time | PKT |
|---|---|---|
| Kiro hackathon credit request closes | Tue Dec 1, 12:00 pm | Wed Dec 2, 01:00 |
| Internal freeze | Thu Dec 3, 11:00 pm | Fri Dec 4, 12:00 |
| Internal submission target | Fri Dec 4, 7:00 am | Fri Dec 4, 20:00 |
| Submission closes | Fri Dec 4, 2:00 pm | Sat Dec 5, 03:00 |
| Judging ends (keep the demo live until then) | Fri Jan 29 2027, 1:00 pm | Sat Jan 30 2027, 02:00 |

## Disclosure

The planning documents were written between Nov 21 and Nov 25, 2026, inside the submission period, with help from Claude Code and AGY CLI. Codex and AGY CLI handled the recorded local implementation and review. Kiro work is deferred. See [the build log](docs/proof/build-log.md). Third-party libraries are listed in `docs/proof/dependencies.md` once pinned.



