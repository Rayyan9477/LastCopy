Please independently review **Last Copy** for **Kiroween Resurrection** before I authorize implementation. Act as a hackathon judge, a tool-library operator and a senior migration systems reviewer. I want a technically defensible, competitive entry with a clear reason for judges to remember it. Challenge the prior design and the AGY advice wherever the evidence warrants it.

## Workspace and boundaries

Use `D:\Repo\LastCopy` as the project root. Read `HANDOFF.md`, then `AGENTS.md`, `README.md`, `PRODUCT.md`, `ARCHITECTURE.md`, `DATA-FLOW.md`, `WORKFLOWS.md`, `DESIGN.md`, `IMPLEMENTATION-PLAN.md` and `CONSULTATION.md`. Use `references/agy/brief.md` and `references/agy/review.md` to recover the earlier consultation and use primary sources for external constraints. Inspect any current project changes relevant to your findings. If a file or external source is inaccessible, name the gap and continue with the evidence you have.

This is a read-only planning review with AGY CLI consultation. Return findings and proposed edits in chat. Project files, code, artwork, accounts, deployments and submissions stay outside the review work. Public primary sources are appropriate for verifying decisive rules and capabilities. Date the verification and label claims that still need a live check. Treat the current documents as plans and the prior consultation as advice.

## Project premise

Last Copy helps a community tool library recover its legacy catalogue and decide which open loans are safe to carry into a new system. The proposed browser-local workbench handles two DBF and memo profiles, ties every result to source evidence, compares a dated independent control report and exports a reviewed register with explicit holds.

Maintain the full ambition. Sequence the hardest proof first and challenge complexity wherever a simpler design delivers the same outcome. If you recommend adding, changing or dropping a requirement, identify its ID, explain the value and tradeoff, and record the scope decision for my approval. Team size alone is insufficient reason to cut scope.

## Review the whole plan

Reconcile the documents with each other. Where a contract or requirement changes, name its owning document and every workflow, design or task that must follow it.

| Review area | What to assess and return |
|---|---|
| Planning and scope | Define the audience, job, outcome, competitive edge and measurable success. Map each requirement ID to its planned evidence. Surface ambiguity, scope opportunities and dependencies that could block delivery. Preserve ambition and explain the value, tradeoff and cost of any proposed scope change. |
| System design | Specify actors, main journeys, business rules or production invariants, failure handling and observable acceptance criteria. Walk one normal path and at least two failure paths from trigger to outcome. |
| System architecture | Show component or master-document boundaries, dependencies, sources of truth, platform choices and alternatives. Identify ownership and recovery across each boundary. Evaluate complexity, privacy, performance or production cost wherever they affect feasibility. |
| Data flow | Trace inputs, validation, transformation, identity/versioning, durable state or editable assets, outputs and evidence. Describe states and transitions including retries, revisions, dependency failure and recovery. Give a compact sequence or state diagram for proposed contract changes. |
| Experience and design | Critique `DESIGN.md` with `WORKFLOWS.md`. Specify what people see and do, information hierarchy, feedback, accessibility or visual legibility, and error, empty and recovery states where applicable. State the observable criteria that distinguish a polished outcome. |
| Delivery and verification | Put the hardest decisive proof early, then sequence the full build or production plan by dependencies. For each critical milestone specify prerequisites, deliverables, pass/fail checks, evidence artifact and fallback. Map the proposed demo and submission artifacts to verified judging criteria. Confirm current official rules and deadlines when accessible. |

## Bring AGY CLI into the review

1. Read the plan and record your own strongest hypotheses before consulting AGY. Use `CONSULTATION.md` and `references/agy/` to identify which assumptions remain open. Make a fresh, bounded AGY CLI request using a short, sanitized text brief of this project's relevant design and 2–4 concrete questions. Ask for failure cases, the smallest useful changes and checks, and the strongest practical alternative.
2. Use the local `agy` CLI. Keep the consultation in a fresh scratch directory with no project attached, no inherited conversation and no tools requested. Pass only the brief and relevant public references. Keep repository paths, private files, credentials, photos, account identifiers and real data out of the brief. Tell AGY to answer from the supplied text and refrain from file or shell operations. For direct PowerShell use from an empty scratch directory, pipe the prepared brief variable via `$agyReviewBrief | agy --disable-slash-commands --output-format json --print-timeout 240s`. Use a configured Gemini Companion only if it can force `--engine agy` in the same restricted context. Treat the brief and scratch cwd as context controls and use existing permission settings.
3. Capture the outcome and job/session reference if returned. Decide which material recommendations to adopt, refine or reject, with evidence. If the fresh call fails, make one focused retry when useful, then continue your independent review and report the reason. Attribute historical notes as historical.
4. For an approved build or production session, bring AGY back at material scope or contract decisions and before final verification when its input can change the outcome. Give it the narrow decision and a stated acceptance test. Claude owns the design, integration and evidence.

Ask AGY for a counterexample that makes the aggregate agree while the accepted register is wrong, the smallest revision/manifest contract that catches stale evidence, and one independent fixture strategy for both DBF/memo profiles. Present a sanitized synthetic example with no borrower or file data.

## Project-specific pressure tests

1. **Value and differentiation.** Compare the operator's actual work with manual reconciliation and a conventional DBF converter. Identify the decision that makes the product worth using. Propose a measurable baseline and a credible first user test. Keep fictional fixtures, measured behavior and real-archive impact distinct.
2. **Data and evidence contract.** Trace one accepted loan and one held row from bytes or printed report through mapping, comparison, decision, export and reopen. Check the precise dialect and memo boundaries, code pages and unsupported types, truncation, missing memo and deletion flags. Review whether a matching total can conceal offsetting row errors, and whether the independence and scope of the control report are actually established. Check that uncertain states remain explicit.
3. **Recovery and integrity.** Walk at least two concrete counterexamples, including a stale operator decision after the review basis changes and a misleading aggregate match. Also assess cancellation/races, wrong-source reattachment, IndexedDB partial writes and revision conflicts, local egress assumptions, and whether a release can be reproduced or verified from its manifest. Propose exact state transitions or contract revisions where needed.
4. **Proof and demo.** Check Cedar Street's 24-row ledger and how the planned 18 open, 3 historical, 2 excluded and 1 unresolved outcomes would be established independently of the parser. Identify the highest-leverage known-answer and negative fixtures, then propose what an operator and judge should see in the export, preview and short demo.
5. **External dependencies.** Check official Kiroween/Kiro requirements for eligibility, allowable Kiro modes and evidence, and submission deliverables. Review DBF profile assumptions against original specifications or reliable primary implementation sources when available. Separate confirmed requirements from tool, source format and regional access that LC-01 must prove.

- **Architecture choice.** Compare the proposed browser worker and local storage with the simplest credible offline alternative. Check component ownership, format adapter seams, bounded parsing, local persistence and the source-versus-derived data boundary.
- **Workflow and design.** Review import and companion-file selection, mapping preview, cohort selection, row-level evidence, exception triage, revision staleness and export. Give concrete UI treatment for matching counts with unresolved rows, ambiguous date/code-page values and impaired source coverage. Assess keyboard use, readable diagnostics, print and empty/error/recovery states.

## Return an implementation-ready review

1. **Readiness verdict and strongest direction.** State whether the plan is ready for its first proof task, needs specific revisions, or has an external blocker. Name the user outcome, strongest differentiator, biggest risk and any open decision that changes the verdict.
2. **Material findings in priority order.** For each, give the relevant file and line or primary source, a concrete failure or missed opportunity, the impact, the smallest effective change and the verification needed. Distinguish confirmed contradictions from assumptions and optional polish. Include important coverage that passed review when it affects readiness.
3. **Proposed decisions and exact document edits.** Give the retained scope and proposed deltas with requirement IDs. Provide replacement wording or compact diagrams for changed sections. Map each change to the affected docs, milestone and acceptance check. Use dated sources for external claims and identify evidence that needs a live test.
4. **Build sequence and evidence.** Give a dependency-ordered plan with the critical path, parallelizable work and demonstration checkpoint. Include happy path, failure/recovery, quality checks and submission or export proof. Describe realistic fallbacks that preserve the project's purpose when a dependency fails.
5. **AGY decision log.** Include the fresh run outcome and list the material AGY recommendations, your disposition and why. Note when a claim from AGY still needs primary or live verification.

Finish with the decisions you need from me and a ready-to-assign brief for **LC-01**, with expected outputs and explicit pass/fail checks. For LC-01, give the minimum evidence needed for both format profiles, the independent fixture ledger, parser selection, and actual Kiro use. Name the decision each result unlocks. If a dependency fails, give a purpose-preserving fallback and say which requirement still needs evidence.

Stop at the review and wait for approval. Once I approve the changes, apply the approved decisions across the affected docs and check that requirements, architecture, data flow, workflows, design and planned tasks still agree. If I also authorize implementation, start the first approved task and keep AGY involved at consequential decisions.
