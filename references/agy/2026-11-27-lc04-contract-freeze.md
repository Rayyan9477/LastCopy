# LC-04 contract freeze

Frozen 2026-11-27 after AGY CLI conversation `3cca6669-9b03-4b7e-bd6c-ce60ae0efa67` (SUCCESS, 38.9162166 s) and checked against the approved fixture ledger. Kiro and Git are deferred.

- Issue identity hashes rule, source role and logical subject. Use physical ordinal only when the business key cannot identify the subject. The basis hashes entire sources and confirmed mapping/scope/report inputs. Decision dependencies instead hash relevant row bytes, semantic parameters, and cited evidence. An unchanged row can carry across a new archive hash. A commit also checks the decision-set head so a stale preview cannot overwrite a newer decision on the same basis.
- Compute initial blocking rules from mapped source facts. An alias with a unique live candidate is an alias issue. Exclusion takes precedence, and every applicable hold must be resolved before accepting a row. Recompute display and comparison issues from the resulting dated cohort. An independent-evidence explanation changes corroboration; a decision to hold/exclude a comparison row is a separately recorded row override.
- Evaluate membership independently at control and cutover. A loan historical at cutover due to a later recorded return still counts at control. The possible range adds unique, apparently open held loan IDs that are not already represented in the cohort.
- A post-cutover shelf check can support a reviewer who explicitly closes the case's held loan by evidence. Retain the check date and the decision; leave the historical return date absent. A borrower confirmation can support an explained report omission. These administrative outcomes require independent evidence tied to the exact loan or tool.
- Missing or incomparable control is Source-only. Unresolved blocking, comparison, or held states yield Reviewed with holds. A cleared aggregate-only comparison gets its own label. The row-keyed reconciled label needs all comparable differences cleared or explained by independent evidence.
- The approved fixture corpus and checksums remain unchanged.

## Sanitized consultation brief

Contract freeze for synthetic Last Copy archive. Use supplied text only, no tools/files/shell/browsing. Return concise normative choices and test counterexamples for identity, dependency digests, decision ordering, two dates and labels. Golden: 24 physical loans, open/historical/excluded/held 16/3/0/5 to 18/3/2/1; report has 18 independently transcribed lines. R17 alias T7->T-007, R18+R19 duplicate same loan ID select R18 and exclude R19, R20 orphan cites deleted catalogue T-099 stays held, R21 deleted exclude, unreferenced deleted catalogue T-098 excluded through recorded policy. Catalogue after 30/1/1. R20 and T-099 each have hold decision. Compare at control independently of cutover: a returned-at-cutover row may be open at control. V3 moves cutover (adds R25 open, R03 later return) carries alias, catalogue hold and policy only. V5 only changes R18 issued date, stales duplicate decision only. V2 wrong alias or duplicate yields ATTRIBUTE_MISMATCH despite equal totals, wrong date convention swaps membership despite equal totals. V6a shelf check after cutover finds T-099 present, operator explicitly closes held loan by evidence without claiming historical return date; V6b borrower confirms still out, 19 vs 18 explained via evidence, open issues otherwise zero. V1 aggregate-only cannot earn row-keyed label. Missing/incomparable scope: Source-only. Equal totals with any unresolved issue or hold: Reviewed with holds. Stable issue key rule+role+business subject, scoped dependencies use per-row bytes and semantic rule inputs, no archive SHA. Commits CAS current basis, keep history. Focus on smallest deterministic freeze, tests and opposing scenario; cite no unverifiable claims.

## AGY response

### Normative Contract Freeze

#### 1. Identity & Issue Keying
* **Normative rule:** Key every issue and decision deterministically by `(rule, role, business_subject)`—never by physical row index, line number, or archive hash.
  * **Aliases:** Canonicalize `T7 -> T-007` (R17) before downstream reference checks, while keeping raw input bytes in the row dependency.
  * **Duplicates:** Bind to the shared business subject (`LoanID`) with distinct roles for selected vs. excluded rows (`R18` selected, `R19` excluded).
  * **Cross-entity holds:** Separate decisions for loan `R20` and deleted catalogue item `T-099` using distinct `(rule, role, business_subject)` keys.
  * **Exclusions:** `R21` (deleted loan) is excluded; unreferenced deleted catalogue `T-098` is excluded via a recorded policy decision.
* **Test counterexamples:**
  * *Row-offset/archive-hash keying:* Breaks identity stability when `V3` adds `R25` or `V5` edits `R18`.
  * *Omitting `role` from the key:* Collapses `R20` (loan hold) and `T-099` (catalogue hold) into a single issue.

#### 2. Dependency Digests, Staling & Commits
* **Normative rule:** Scope each decision's dependency digest strictly to its **per-row bytes** and **semantic rule inputs** (e.g., alias mapping, policy ID, relevant date boundary). Never use a whole-archive SHA.
* **Commits:** Append-only history using **CAS against the current basis** (rejecting writes if the underlying scoped digest or head changed).
* **Test counterexamples:**
  * *Archive-wide SHA:* Fails `V3` (must carry forward `R17` alias, `T-099` hold, and `T-098` policy when cutover moves and `R25`/`R03` change) and fails `V5` (must stale *only* the `R18+R19` duplicate decision when `R18`'s issued date changes).
  * *Key-only digest (no per-row bytes):* Fails `V5` by failing to stale the duplicate decision when `R18`'s issued date changes.

#### 3. Decision Ordering & State Counts
* **Normative ordering:**
  1. **Exclusions & policy:** Exclude deleted loan (`R21`) and unreferenced deleted catalogue (`T-098` via recorded policy).
  2. **Alias resolution:** Apply `T7 -> T-007` (`R17`: `held -> open`).
  3. **Deduplication:** On duplicate `LoanID` (`R18+R19`), select `R18` (`held -> open`) and exclude `R19` (`held -> excluded`).
  4. **Referential holds:** `R20` citing deleted `T-099` remains `held`, emitting separate hold decisions for `R20` and `T-099`.
  5. **Control comparison & evidence:** Reconcile open set at control date against the 18 independently transcribed report lines; apply operator/borrower evidence (`V6a`, `V6b`).
* **Golden target:**
  * Loans (`24`): `open/historical/excluded/held` transitions `16/3/0/5` $\rightarrow$ `18/3/2/1`.
  * Catalogue (`32`): `30/1/1` (`30` active, `1` excluded [`T-098`], `1` held [`T-099`]).
* **Test counterexample:** Evaluating orphan checks *before* alias resolution (`T7 -> T-007`) falsely holds `R17` as an orphan.

#### 4. Two Dates (Cutover Date vs. Control Date)
* **Normative rule:** Evaluate report comparison at **control date** independently of **cutover date**. A row returned at cutover may still be **open at control** (e.g., `R03` in `V3` with a later return).
* **Test counterexamples (`V2`):**
  * *Wrong alias or duplicate selection:* Yields `ATTRIBUTE_MISMATCH` on row-keyed comparison even when totals are equal (`18 == 18`).
  * *Wrong date convention (e.g., using cutover instead of control):* Swaps open-set membership while keeping totals equal (`18 == 18`), which must fail membership reconciliation.

#### 5. Labels & Evidence Resolution
* **Normative label rules:**
  * Missing or incomparable scope $\rightarrow$ **`Source-only`**.
  * Aggregate-only comparison (`V1`) $\rightarrow$ **cannot** earn a row-keyed label.
  * Equal totals with any unresolved issue or hold (e.g., Golden `18 == 18` with `R20`/`T-099` held) $\rightarrow$ **`Reviewed with holds`**.
  * **`V6a` (shelf check after cutover finds `T-099` present):** Operator explicitly closes the held loan by evidence **without** claiming or fabricating a historical return date.
  * **`V6b` (borrower confirms still out):** `19 vs 18` discrepancy is explicitly explained via evidence, leaving zero open issues.

---

### Opposing Scenario (What Fails Without This Freeze)
A naive **totals-first, archive-hashed** pipeline fails every control check:
1. **False green on Golden & V2:** Treating `18 == 18` as clean hides `R20`/`T-099` holds (must be `Reviewed with holds`), masks `ATTRIBUTE_MISMATCH` on wrong alias/duplicate, and misses swapped membership from wrong date boundaries.
2. **Over-staling & under-staling:** Archive-SHA dependencies blow away carried-forward alias/hold/policy decisions on `V3` and unrelated decisions on `V5`.
3. **Fabricated history (`V6a`) & label inflation (`V1`):** Auto-closing `R20` as `historical` invents a return date, and awarding row-keyed labels to aggregate-only checks (`V1`) misrepresents verification scope.
