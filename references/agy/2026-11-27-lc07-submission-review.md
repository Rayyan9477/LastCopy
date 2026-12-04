# LC-07 local submission consultation

AGY CLI reviewed the build-bound evidence and the deferred publication state in conversation `d26c2569-2b12-4b5c-b315-8ca88c9a8b48`. Codex retained the Cedar Street held-loan story, explicit synthetic-data scope and cross-browser evidence in the draft. The official rules require actual Kiro use for the target event. A local case file, release ZIP and replay record already exist. A public repository, public demo and judging URL remain launch prerequisites. The user subsequently reported that Git is initialized and asked for no commits.

## Advisory response

### Submission Plan Review: Last Copy Resurrection

---

### 1. Local Completion vs. Missing Prerequisites vs. Risks

#### Local Completion (Observed on Synthetic Data)
Based strictly on the supplied archived build evidence (`build: 9ae53df8325c1a65125e81ac18c51c65dea48f1c0616d396fe3b67a0712d0d29`, `date: 2026-11-27`) with contributions from **AGY** and **Codex**:
* **Fixture & Test Coverage:** `69` fixture files, `70` reproduced outputs, and `91` passing/recorded tests across `dBASE III / DBT` and `Visual FoxPro / FPT` profiles.
* **Row-Level Offsetting Detection:** Across 4 variants (`V2-O1`–`V2-O4`), each with `18` accepted items where aggregate totals were equal (`"Missed by the equal total"`), row-level checks caught:
  * `V2-O1` (*Wrong duplicate chosen*): Different printed item or issue date for `L-1018`.
  * `V2-O2` (*Wrong date convention*): `L-1016` printed without a cohort match; `L-1022` absent from report.
  * `V2-O3` (*Wrong alias chosen*): Item code for `L-1017` differs.
  * `V2-O4` (*Omitted open row and extra deleted row*): `L-1016` printed without a cohort match; `L-1021` absent from report.
* **Incremental Stale-Review Handling:** Editing `"Loan R18 issue date changed"` against `"Reviewed revision"` flagged `1` changed item and retained `5`.
* **Zero-Request Cross-Browser Replay:** Chromium (`159.0.8154.6`) and Firefox (`159.0`) each replayed `2` flows with `0` network requests, `held: ["L-1020"]`, and an identical `businessDigest` (`b0cce49eeeaf4d3fedcb2e0049232d5f942fcfe47e6df4f378d7352f1754ec0c`).
* **Accessibility (`4.14.0`):** `12` surfaces checked with `0` serious and `0` critical issues, and `keyboard`, `reflow`, and `cancel` all `true`.

#### Missing Prerequisites (Required Before Any External Submission)
* **User Authorization:** Deployment, publication, and submission are **not authorized**.
* **Git / Repository Evidence:** Git is deferred; no repository URL, commit history, or release artifact is supplied.
* **Kiro Decision:** Kiro is deferred; confirm whether Kiro is required for the target submission track or remains excluded.
* **Submission Package Assets:** Devpost project copy, recorded local demo/screenshots, and any required team/tool attribution details (listing only AGY and Codex unless Kiro is later used).

#### Risks
* **Synthetic-Only Evidence:** All metrics come from synthetic data; real-world legacy database quirks, participant trials, and production outcomes are unverified.
* **Inaccurate-Claim Risk:** Any draft that implies Kiro usage, hosted availability, participant trials, production outcomes, or an active Git repository would misrepresent the current state.
* **Aggregate-Total Blind Spot in Demos:** Because `V2-O1`–`V2-O4` all pass equal-total checks (`accepted: 18`), a high-level summary demo without row-level inspection would miss the core value proposition.
* **Reproducibility Gap:** Without Git history or a packaged artifact, external reviewers cannot independently verify build `9ae53df8...`.

---

### 2. Accurate Short Devpost Description (Local Draft)

> **Last Copy Resurrection** is a local-first verification and recovery workbench for legacy `dBASE III / DBT` and `Visual FoxPro / FPT` records, built with **AGY** and **Codex**. On synthetic test suites (`69` fixture files, `70` reproduced outputs, `91` tests), it catches row-level discrepancies—such as wrong duplicates, date-convention mismatches, alias errors, and omitted open vs. deleted rows—that equal aggregate totals miss. It preserves prior review work during targeted edits (`1` changed, `5` retained on a single loan issue-date change), replays deterministically across Chromium and Firefox with `0` network requests and matching business digests, and passes `4.14.0` accessibility checks across `12` surfaces (`0` serious, `0` critical) with keyboard navigation, reflow, and cancellation support.

---

### 3. Recommended Demo Emphasis (Local Draft)

1. **Aggregate Totals vs. Row-Level Truth (`V2-O1`–`V2-O4`):**
   Show how all four offsetting variants report `18` accepted items and an equal total, then surface the exact row-level catches (`L-1016`, `L-1017`, `L-1018`, `L-1021`, `L-1022`) across `dBASE III / DBT` and `Visual FoxPro / FPT` fixtures.
2. **Targeted Stale-Review Invalidation:**
   Demonstrate changing `"Loan R18 issue date changed"` on a `"Reviewed revision"` and show that only `1` item is marked changed while `5` are retained.
3. **Offline, Cross-Browser Determinism:**
   Run the `2` replayed flows in Chromium (`159.0.8154.6`) and Firefox (`159.0`), highlighting `0` network requests, `held: ["L-1020"]`, and the identical `businessDigest` (`b0cce49e...`).
4. **Accessibility & Keyboard-First Controls:**
   Walk through one of the `12` checked surfaces using keyboard navigation, reflow, and cancel actions (`0` serious / `0` critical under `4.14.0`).
