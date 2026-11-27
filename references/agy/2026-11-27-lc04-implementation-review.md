# LC-04 AGY implementation review

AGY CLI returned SUCCESS in conversation `5db432b7-9a21-4803-be99-fb02369ce4ad` on a bounded read-only prompt with the five LC-04 domain source files. The input contained implementation code for a synthetic archive and no case data. Codex applied the following dispositions.

| Finding | Disposition |
|---|---|
| Alias outcome can become incompatible with cutover after a date change | Included the resulting open-at-cutover predicate in accepted alias decisions. V3 still carries the alias when the predicate is unchanged. |
| Loans source position might be arbitrary | The setup and base constructors enforce catalogue then loans. Lookups in the scoped dependency code now select by role where used. |
| Shelf presence could explain a different printed item or date | A report attribute explanation now requires borrower confirmation of the exact accepted item and issue date. Added a regression test for unsupported shelf evidence. |
| A later administrative closure could remove a previously printed loan | Preserved comparable printed membership and recorded a separate administrative movement without an invented return date. Tested the printed counterexample as well as V6a. |
| Policy should compare the catalogue item code | Used the mapped item field. The current catalogue schema maps the same code to ID and item. |

## AGY response

Here are five concrete correctness defects in the supplied TypeScript:

### 1. Stale decision dependencies: `ITEM_ALIAS` is missing from `temporalRules`
* **Code reference:** `decision-dependencies.ts` (`temporalRules`), `decision-dependencies.ts` (`datesMatter` in `dependencyDigest`), coupled with `review-actions.ts` (`makeDecision`).
* **Defect:** `makeDecision` enforces cutover-date consistency (`openAt(row, base.prepared.scope.cutoverDate)`) for all accepted `loans` rows, including `ITEM_ALIAS` resolutions. However, `ITEM_ALIAS` is omitted from `temporalRules`, so `datesMatter` is `false` and `dependencyDigest` omits `controlDate`, `cutoverDate`, and `characterDatePolicy` for `ITEM_ALIAS` decisions.
* **Realistic failing state:** An `ITEM_ALIAS` issue on an unreturned loan issued `2025-03-20` is resolved as `accept-open` under `cutoverDate = '2025-03-31'`. Later, `cutoverDate` is corrected to `'2025-03-15'` (or `characterDatePolicy` changes). `reconcile` computes the unchanged `dependencyDigest` and keeps the decision `resolved` as `accept-open` instead of marking it `stale`, even though the row is no longer open at `cutoverDate`.
* **Smallest fix:** Add `'ITEM_ALIAS'` to `temporalRules` in `src/domain/decision-dependencies.ts`.

---

### 2. Stale decision dependencies: `characterDatePolicy` is hardcoded to `sources[1]`
* **Code reference:** `decision-dependencies.ts` (`base.prepared.sources[1].mapping.role === 'loans' ? base.prepared.sources[1].mapping.characterDatePolicy : undefined`).
* **Defect:** Unlike `decisionEvidence` (which locates the source via `find(({ role }) => role === row?.role)`), `dependencyDigest` assumes the `loans` source is always at index `1`. If `loans` is at index `0` (or `sources` has only one entry), `characterDatePolicy` is `undefined` (or throws a `TypeError` when `sources[1]` is missing).
* **Realistic failing state:** A case is prepared with `sources` ordered `[loans, catalogue]`. An operator resolves `DATE_IMPLAUSIBLE` or `POLICY_SENSITIVE` on a loan, then updates `characterDatePolicy` on the `loans` source. Because `sources[1].mapping.role` is `'catalogue'`, `characterDatePolicy` remains `undefined` in `dependencyDigest` and the decision never becomes `stale`.
* **Smallest fix:** Look up the loans source by role: `base.prepared.sources.find(({ role }) => role === 'loans')?.mapping.characterDatePolicy`.

---

### 3. Operator evidence: `ATTRIBUTE_MISMATCH` accepts any `shelf-check` regardless of `result`
* **Code reference:** `review-actions.ts` (`makeDecision`, report-role validation).
* **Defect:** For `ATTRIBUTE_MISMATCH`, `makeDecision` accepts any `IndependentEvidence` entry with `entry.kind === 'shelf-check'` whose `subject` matches an affected row's `item`, without checking `entry.result`. A `shelf-check` with `result: 'present'` (meaning the item is on the shelf, not out on loan) is accepted as explaining a printed report attribute mismatch.
* **Realistic failing state:** A loan appears on the control report with a different item code or issue date (`ATTRIBUTE_MISMATCH`). An operator records a `shelf-check` with `result: 'present'` for that item and cites it in `appendDecision`. `makeDecision` accepts it, marking `ATTRIBUTE_MISMATCH` as `resolved` (`explained`) and allowing `reconcile` to reach `'Reviewed and reconciled'` despite evidence that the item is on the shelf.
* **Smallest fix:** Require `entry.result === 'absent'` on the `shelf-check` branch in `makeDecision` (or require `borrower-confirmation` with `result === 'confirmed-out'` for `ATTRIBUTE_MISMATCH`).

---

### 4. Conservative reconciliation & date/evidence semantics: `closed-by-evidence` loans are unconditionally dropped from `cohort`
* **Code reference:** `reconcile.ts` (`cohort` filter `row.effectiveReturnState !== 'closed-by-evidence'`), coupled with `review-actions.ts` (`makeDecision`) and `review-actions.ts` (`appendEvidence`).
* **Defect:** A `closed-by-evidence` loan has no recorded `returnDate` and satisfies `openAt(row, controlDate)`. `reconcile` unconditionally excludes it from `cohort` (the `controlDate` opening count), treating it as returned on or before `controlDate` even when the cited `shelf-check` or `borrower-confirmation` has `checkedOn > controlDate` (e.g. observed at `cutoverDate`).
* **Realistic failing state:** `controlDate` is `2025-03-15` and `cutoverDate` is `2025-03-31`. Loan `L-10` was issued `2025-03-10` with no `returnDate`, was genuinely out on `2025-03-15` (so it appears on the `2025-03-15` control report), and is found `present` on a `2025-03-25` shelf check. Resolving `L-10` as `accept-historical` with `closedByEvidence: true` drops it from `cohort`, causing `compareControl` to emit an unresolvable `REPORT_LINE_UNMATCHED` for `L-10`'s printed line; if `L-10` is absent from the report, `rollForward.opening` silently omits it without evidence it was returned by `controlDate`.
* **Smallest fix:** Only exclude a `closed-by-evidence` loan from `cohort` when the supporting closure evidence establishes return on or before `controlDate` (`checkedOn <= controlDate`), keeping it in `cohort` (or `held`) when `checkedOn > controlDate`.

---

### 5. Branch / catalogue policy semantics: `unreferencedDeleted` checks `row.id` instead of `row.item`
* **Code reference:** `review-rules.ts` (`unreferencedDeleted`).
* **Defect:** `references` is built from `row.item` on `loans` rows (and `sourceIssues`, `dependencyDigest`, and `makeDecision` all match catalogue rows to loans by `row.item`), but `unreferencedDeleted` tests `row.id && !references.has(normalizeItemAlias(row.id))` on deleted catalogue rows.
* **Realistic failing state:** A deleted in-scope catalogue row has `id: 'CAT-42'` and `item: 'DRILL-07'`, while an in-scope loan references `item: 'DRILL-07'`. `unreferencedDeleted` checks `'CAT-42'` against `references` (`{'DRILL-07'}`), falsely marks the row eligible, and allows `appendPolicy` to bulk-exclude it under `exclude-unreferenced-deleted` despite the active loan reference.
* **Smallest fix:** Check `row.item` instead of `row.id` in `unreferencedDeleted`: `row.item && !references.has(normalizeItemAlias(row.item))`.
