# LC-01 AGY corpus readiness review

Sanitized advisory consultation. Conversation `c40cc9c2-fe3f-4735-ac89-30ec55773163`, status SUCCESS, 10.5505276 seconds, 1 turn. Its assessment is limited to supplied facts.

## Brief

```text
Independently assess this synthetic fixture gate from supplied facts only. No files, shell, tools or browsing. Return a table of checked, partial, or unverified and three highest-priority gaps, in at most 450 words. Two golden DBF/memo profiles (dBASE III DBT and VFP FPT) built with independent writer, compared against seven golden/variant DBFs with an independent reader; raw structure separately asserted all golden fields, 26 profile-specific negative cases and V5 one-field byte diffs; 70 generated binary files reproduced byte-for-byte in a clean scratch build. Synthetic report has 18 lines, PDF text extracted with a second tool. Blank and null dates distinguished by raw flag assertions; N7 has a populated date under a set null bit, which the reference reader does not apply. Wrong-but-valid memos preserve DBF pointer bytes and block geometry but have differing text, verified independently. DBT missing terminator changes one pointer to a correctly aligned final block within the declared bound. Answer-key inventory is hashed, not yet user-approved. No app parser code or git history exists. Kiro access/spec/hooks and the full browser DBF dependency bakeoff are still pending. Two-date cohort nuance is logged for a later freeze. Main expected loans 16/3/0/5 before review, 18/3/2/1 after. Is the corpus candidate fit to send for human sign-off, and which acceptance claims would be premature?
```

## Response

### Verification Status

| Area | Status | Evidence & Caveat |
| :--- | :--- | :--- |
| **Clean-build determinism** | **Checked** | 70 generated binary files reproduced byte-for-byte in a clean scratch build. |
| **Golden/variant DBFs & raw structure** | **Checked** | 2 golden profiles (dBASE III DBT, VFP FPT) built with independent writer, checked against 7 golden/variant DBFs with independent reader; raw assertions cover all golden fields, 26 negative cases, and V5 one-field diffs. |
| **Memo & terminator invariants** | **Checked** | Wrong-but-valid memos preserve DBF pointers/geometry with differing text (verified independently); DBT missing terminator points to an aligned final block within bound. |
| **Synthetic report PDF** | **Checked** | 18-line report verified via PDF text extraction with a second tool. |
| **Blank vs. null dates (N7)** | **Partial** | Raw flag assertions distinguish blank/null dates, and N7 has a populated date under a set null bit, but the reference reader does not apply the null bit. |
| **Answer-key & cohort expectations** | **Partial** | Answer-key inventory is hashed; expected loans updated from `16/3/0/5` to `18/3/2/1` after review, but two-date cohort nuance is deferred to a later freeze and user approval is pending. |
| **App parser & browser DBF bakeoff** | **Unverified** | No app parser code or git history exists; full browser DBF dependency bakeoff is pending. |
| **Kiro integration** | **Unverified** | Kiro access, spec, and hooks are still pending. |

---

### Three Highest-Priority Gaps

1. **No app parser, git history, or browser DBF bakeoff:** The corpus has not been exercised against any application parser or browser DBF library candidate.
2. **Unapproved answer key & deferred cohort nuance:** The answer-key inventory is only hashed (not user-approved), expected loan counts shifted post-review (`16/3/0/5` to `18/3/2/1`), and the two-date cohort nuance is pushed to a later freeze.
3. **Reference-reader null-bit blind spot & pending Kiro artifacts:** The reference reader ignores N7's set null bit, and Kiro access/spec/hooks cannot yet validate workflow compliance.

---

### Fit for Human Sign-Off & Premature Claims

* **Fit for sign-off?** **Conditionally yes for initial corpus review only**—deterministic generation, raw structural checks, and independent reader/writer cross-checks are strong enough to put the binary candidate and hashed answer-key (`18/3/2/1`) in front of a human reviewer, provided the N7 reader limitation and deferred two-date cohort freeze are explicitly disclosed. It is **not** fit for implementation or release sign-off.
* **Premature acceptance claims:**
  * Claiming the answer key or cohort expectations are finalized/approved.
  * Claiming application or browser DBF parser readiness or dependency selection.
  * Claiming end-to-end null-date handling parity via the reference reader.
  * Claiming Kiro spec or hook compliance.
