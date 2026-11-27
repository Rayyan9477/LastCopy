# Last Copy fixture corpus and answer key

This document is the single source of truth for what the fixtures contain and what Last Copy must conclude from them. LC-01 turns it into `fixtures/`. All names, members, tools and notes are fictional and original. Codes, states, dispositions and labels come from [DATA-FLOW.md](DATA-FLOW.md).

## Independence rules

1. **Answer key first.** LC-01 part B writes the ledgers, decisions and reconciliation expectations from this document. LC-01 part C completes the adapter expectations from header arithmetic and the mutation specifications, never from Last Copy output. The user signs off the whole answer key (initials and date in `fixtures/golden/cedar-street/ledger/README.md`) before any commit touches `src/formats/`. Git history is the evidence of order.
2. **Independent bytes.** Valid tables are written by the Python `dbf` package (BSD), an implementation independent of Last Copy. Negative fixtures come from documented byte-level mutation scripts.
3. **Independent oracle.** The Python `dbfread` package (MIT) reads every valid fixture and must equal the ledger. A separate structural script asserts the defining bytes of every negative fixture.
4. **No shared code.** `tools/fixtures/` shares no code with `src/`. The report generator applies the legacy report rules below to the ledger, never to Last Copy output.
5. **Deterministic.** Header dates and all inputs are fixed. Rebuilding reproduces `fixtures/MANIFEST.sha256`. `fixtures/ANSWER-KEY.sha256` hashes the answer-key files, and `check_answer_key.py` compares them.
6. **Live checks.** Byte values marked *verify* are confirmed against two sources in `docs/proof/capabilities.md` before fixtures are generated.

## Cedar Street Tool Library (main fixture)

Branch `MAIN`. Control date and cutover date are both **2026-04-18**; header last-update dates match. Report scope: branch MAIN, open loans as at 2026-04-18.

### Tables

| Table | Profile A (dBASE III PLUS, 0x83) | Profile B (Visual FoxPro, 0x30) |
|---|---|---|
| TOOLS | TOOLNO C(6), DESCR C(30), CATEGORY C(12), BRANCH C(4), CONDITION M. Memo `TOOLS.DBT`. Code-page mark 0x00. | Same fields plus ADDED T (2019-06-01 00:00:00 for every item). Memo `TOOLS.FPT`. Code-page mark 0x03 (Windows-1252). |
| LOANS | LOANNO C(8), TOOLNO C(6), MEMBER C(6), DATEOUT D, DATEIN D, BRANCH C(4), NOTES M. Memo `LOANS.DBT`. Code-page mark 0x00; ASCII text only. | LOANNO C(8), TOOLNO C(6), MEMBER C(6), DATEOUT D, DATEIN D **nullable**, LOANDAYS I (14 on every row), BRANCH C(4), CREATED T (DATEOUT at 10:00:00), NOTES M. Memo `LOANS.FPT`. Code-page mark 0x03. |

Mapping conventions the operator confirms:

- **Profile A:** a blank DATEIN means no recorded return.
- **Profile B:** a NULL DATEIN means no recorded return. A blank DATEIN has no convention.

In both profiles, MEMBER maps to borrowerRef.

### Catalogue (32 physical rows)

| Ordinal | TOOLNO | Notes | Expected |
|---|---|---|---|
| 1-30 | T-001 to T-030 | Live items.<br>• T-007 is "Cordless drill 18V", with CONDITION memo "Chuck sticks; still works."<br>• T-014 is "Søren's bench vise". In Profile A, ø is byte 0x9B (CP850, *verify*), which CP437 decodes as ¢. In Profile B, ø is 0xF8 (Windows-1252). | accepted |
| 31 | T-098 | Deletion-flagged; no loan references it | excluded by policy P1 |
| 32 | T-099 | "Tile saw 7in", deletion-flagged, CONDITION memo "Written off? Check shelf." | held (DEC-3b) |

### Loans (24 physical rows)

DATEIN is blank in Profile A and NULL in Profile B unless a date is shown. Every row is BRANCH MAIN, with MEMBER `M-00nn` where nn is the ordinal.

| Ord | LOANNO | TOOLNO | DATEOUT | DATEIN | Flag / NOTES | Report line | Expected after review | Issues before review |
|---|---|---|---|---|---|---|---|---|
| R01 | L-1001 | T-001 | 2026-03-28 | | | 1 | accepted-open | |
| R02 | L-1002 | T-002 | 2026-03-30 | | | 2 | accepted-open | |
| R03 | L-1003 | T-003 | 2026-04-01 | | | 3 | accepted-open | |
| R04 | L-1004 | T-004 | 2026-04-02 | | | 4 | accepted-open | |
| R05 | L-1005 | T-005 | 2026-04-11 | | | 5 | accepted-open | |
| R06 | L-1006 | T-006 | 2026-04-04 | | | 6 | accepted-open | |
| R07 | L-1007 | T-008 | 2026-04-04 | | NOTES "Battery charger lent with drill." | 7 | accepted-open | |
| R08 | L-1008 | T-009 | 2026-04-06 | | | 8 | accepted-open | |
| R09 | L-1009 | T-010 | 2026-04-07 | | | 9 | accepted-open | |
| R10 | L-1010 | T-011 | 2026-04-08 | | | 10 | accepted-open | |
| R11 | L-1011 | T-013 | 2026-04-10 | | | 11 | accepted-open | |
| R12 | L-1012 | T-014 | 2026-04-11 | | | 12 | accepted-open | |
| R13 | L-1013 | T-015 | 2026-04-13 | | | 13 | accepted-open | |
| R14 | L-1014 | T-016 | 2026-04-14 | | | 14 | accepted-open | |
| R15 | L-1015 | T-017 | 2026-04-15 | | | 15 | accepted-open | |
| R16 | L-1016 | T-018 | 2026-04-16 | | | 16 | accepted-open | |
| R17 | L-1017 | `T7` | 2026-04-17 | | | 17 (prints T-007) | accepted-open (DEC-1) | ITEM_ALIAS |
| R18 | L-1018 | T-012 | 2026-04-09 | | | 18 | accepted-open (DEC-2) | DUPLICATE_LOAN_ID (with R19) |
| R19 | L-1018 | T-021 | 2026-03-02 | | NOTES "Keyed twice; replaced by entry of 09/04." | none | excluded (DEC-2) | DUPLICATE_LOAN_ID |
| R20 | L-1020 | T-099 | 2026-03-14 | | NOTES "Member moved away. Tool not seen since March." | none | **held** (DEC-3a) | ORPHAN_LOAN |
| R21 | L-1021 | T-005 | 2026-04-11 | | Deletion-flagged (cancelled same-day entry) | none | excluded (DEC-4) | DELETED_ROW |
| R22 | L-1022 | T-019 | 2026-03-20 | 2026-04-03 | | none | historical | |
| R23 | L-1023 | T-020 | 2026-03-25 | 2026-04-10 | | none | historical | |
| R24 | L-1024 | T-022 | 2026-04-01 | 2026-04-15 | | none | historical | |

Loan number L-1019 is never used; keep the gap.

### Legacy report rules modelled by the report generator

These are assumptions about the fictional retired application, not claims about any real product:

1. Item lookups ignore dashes and leading zeros, so `T7` prints as T-007.
2. Deletion-flagged records are hidden, the xBase `SET DELETED ON` behaviour. R21 is omitted, and R20 is omitted because its item T-099 is deleted.
3. The report walks a unique index on loan number, so only the first physical L-1018 (R18) prints.

The report PDF has the header "Cedar Street Tool Library · Loans outstanding · Branch MAIN · as at 18/04/2026". It prints 18 lines (Loan, Tool, Description, Member, Out as DD/MM/YYYY) in the order above, then "Loans outstanding: 18". It has a text layer and no scripts.

### Review decisions (`ledger/decisions.json`)

| ID | Subject | Outcome | Evidence cited |
|---|---|---|---|
| DEC-1 | ITEM_ALIAS L-1017 | R17 accept-open as T-007 | Report line 17 (parser-independent); catalogue T-007 |
| DEC-2 | DUPLICATE_LOAN_ID L-1018 | R18 accept-open; R19 exclude | Report line 18 matches R18's item and date; R19 matches no line |
| DEC-3a | ORPHAN_LOAN L-1020 | R20 hold | Reason "item record deleted; tool location unknown"; next action "shelf check T-099" |
| DEC-3b | DELETED_ROW catalogue T-099 | T-099 hold | Same reason and next action as DEC-3a |
| DEC-4 | DELETED_ROW L-1021 | R21 exclude | Deletion flag; same item and date as L-1005 on report line 5 |
| P1 | Policy | Exclude deletion-flagged catalogue items that no loan row references (T-098) | Policy record |

No main-path decision cites memo text.

### Expected results

| State | Loans: accepted / historical / excluded / held | Catalogue: accepted / excluded / held | Comparison | Label |
|---|---|---|---|---|
| Before review | 16 / 3 / 0 / 5 | 30 / 0 / 2 | row-keyed, discrepant: report 18, cohort 16, 2 lines pending on held rows (L-1017, L-1018), possible range 16-20 | Reviewed with holds |
| After DEC-1 to DEC-4 and P1 | 18 / 3 / 2 / 1 | 30 / 1 / 1 | row-keyed, matched 18 = 18, possible range 18-19, explained differences 0 | Reviewed with holds |

The verification sheet lists:

- **Profile A:** R20/T-099, R12 (its item description was decoded under a code page the header did not declare), and 2 accepted rows from the deterministic draw.
- **Profile B:** R20/T-099 and 2 rows from the draw. The code page is declared, so R12 does not qualify.

Tests assert the required rows, the sample size and replay stability, not which drawn rows appear.

## Reconciliation variants

Variants live in `fixtures/variants/<ID>/`, each with its changed inputs, any `ledger/` and `decisions.json` of its own, and `expected.json`.

| ID | Change from the main fixture | Expected |
|---|---|---|
| V1 | Aggregate-only report: total 18, no lines.<br>• PAIR-1 confirms the loans memo pairing after the operator spot-checks R07's note.<br>• DEC-1 cites the normalized catalogue match.<br>• DEC-2 cites R19 NOTES. | **Before review:** AGGREGATE_MISMATCH (18 against 16).<br>**After decisions:** that issue retires; comparison aggregate, matched; label Reviewed with holds.<br>**With V6a decisions added:** Reviewed, aggregate only. |
| V2-O1 | Decision set accepts R19 and excludes R18 | Count 18; ATTRIBUTE_MISMATCH L-1018; Reviewed with holds |
| V2-O2 | Profile A loans with DATEOUT and DATEIN as C(8) `DD/MM/YY` (years below 50 map to 20YY).<br>• Snapshot and cutover 2026-05-31; control date and report as at 2026-04-18.<br>• Every date has day equal to month (01/01 to 04/04), except R16 DATEOUT `05/04/26`, R22 DATEOUT `03/03/26` and R22 DATEIN `05/04/26`.<br>• R05 and R21 share `04/04/26`.<br>• The O2 ledger fixes every date, and the report is regenerated from it. | **Mapping evidence:** both policies parse every date with 0 invalid; POLICY_SENSITIVE is raised for R16 and R22.<br>**DD/MM decision set** (DEC-P16 and DEC-P22 confirm DD/MM, citing line 16 and R22's absence): matches the main fixture.<br>**MM/DD decision set** (operator error): cohort count still 18, with REPORT_LINE_UNMATCHED L-1016 and NOT_ON_REPORT L-1022. At cutover, R16 is accepted-open with POST_CONTROL_MOVEMENT and R22 is historical. |
| V2-O3 | DEC-1 maps R17 to T-023 | Count 18; ATTRIBUTE_MISMATCH L-1017 |
| V2-O4 | Row override excludes R16, citing only its source row; DEC-4 replaced by accepting R21 as open, citing only its source row | Count 18; REPORT_LINE_UNMATCHED L-1016; NOT_ON_REPORT L-1021 |
| V3 | Newer loans copy, snapshot 2026-05-02: new row R25 (L-1025, T-024, out 2026-04-25, member M-0025); R03 DATEIN 2026-04-28. Added to the main case as a new source, with cutover 2026-05-02; control date and report unchanged. | DEC-1, DEC-3b and P1 are carried; DEC-2, DEC-3a and DEC-4 go stale, because their rules declare dates. After re-confirming them:<br>• control cohort matched 18 = 18;<br>• register at cutover 18 / 4 / 2 / 1 over 25 rows;<br>• roll-forward 18 + 1 − 1 = 18;<br>• R25 has POST_CONTROL_MOVEMENT and corroboration none;<br>• label Reviewed with holds, with limits listing 1 source-only movement. |
| V4 | Report header says Branch ANNEX | SCOPE_INCOMPARABLE; comparison incomparable; label Source-only, although the totals coincide |
| V5 | Newer loans copy: R18 DATEOUT 2026-04-10, everything else identical, added as a new source | DEC-2 stale; DEC-1, DEC-3a, DEC-3b, DEC-4 and P1 carried (5 carried). After a new decision accepting R18: ATTRIBUTE_MISMATCH L-1018 (04-09 against 04-10); Reviewed with holds. |
| V6a | Evidence EV-1: shelf check on 2026-04-20 finds T-099 present.<br>• DEC-6a supersedes DEC-3a: R20 accept-historical, return state closed-by-evidence.<br>• DEC-6b supersedes DEC-3b: T-099 accept. | Loans 18 / 4 / 2 / 0; catalogue 31 / 1 / 0; comparison matched; possible range 18-18; label Reviewed and reconciled |
| V6b | Evidence EV-2: shelf check finds T-099 absent. Evidence EV-3: borrower confirms L-1020 is still out.<br>• DEC-6c supersedes DEC-3a: R20 accept-open.<br>• DEC-6d supersedes DEC-3b: T-099 accept.<br>• DEC-6e resolves NOT_ON_REPORT L-1020, citing EV-3. | Loans 19 / 3 / 2 / 0; catalogue 31 / 1 / 0; comparison explained, report 18 against cohort 19, explained differences 1; R20 corroboration independent; label Reviewed and reconciled, with the limit "control report omitted 1 loan; independently confirmed" |

## Negative fixtures

Each class is built for both profiles unless the mutation says otherwise. Each lives in `fixtures/negative/<ID>/<profile>/` with `expected-adapter.json` (mutation, defining bytes, coverage, diagnostics with locators). Where dispositions change, an `expected.json` sits alongside it.

| ID | Mutation | Expected |
|---|---|---|
| N1 | File cut 10 bytes into record 20; no EOF marker | observedRows 19, missingRows 5, unreadTailBytes 10; TRUNCATED_RECORD at ordinal 20 with its byte offset; HEADER_COUNT_MISMATCH; EOF_MARKER_ABSENT; no invented rows |
| N2a | Header count 26 with 24 records and EOF | observedRows 24, missingRows 2; HEADER_COUNT_MISMATCH |
| N2b | Header count 22 with 24 records before EOF | observedRows 24, beyondDeclared 2; HEADER_COUNT_MISMATCH; rows 23-24 flagged ROW_BEYOND_DECLARED_COUNT and held |
| N2c | Header record length one byte larger than the sum of field lengths plus the deletion byte | HEADER_INVALID; rows not interpreted; header and unread bytes shown |
| N3 | Loans memo file absent | MEMO_FILE_MISSING; scalar fields intact; memo fields of R07, R19 and R20 memo-missing; main-path dispositions unchanged |
| N4a | R20 NOTES pointer beyond the memo's next free block | MEMO_POINTER_OUT_OF_RANGE on that field only; pairing inconsistent |
| N4b | Loans table paired with a structurally valid memo from a second fictional table (Birch Lane) under the same name | Pairing structurally-consistent. Under V1 without PAIR-1, DEC-2's memo citation raises MEMO_PAIRING_UNVERIFIED. If the operator confirms the pairing, the substitution cannot be detected, and the limits state that pairing was confirmed by the operator, not proven. |
| N4c | Profile A: R07 memo with no 0x1A before the traversal bound. Profile B: R07 memo block with type value 7. | MEMO_TERMINATOR_ABSENT (A) or MEMO_BLOCK_INVALID (B) on that field only; pairing inconsistent |
| N5 | R10 deletion-flagged with no return | DELETED_ROW; R10 held, never historical; report line 10 pending |
| N6 | High-bit text with code-page mark 0x00. Profile A main already has this; the Profile B variant uses Windows-1252 bytes with mark 0x00. | CODEPAGE_UNDECLARED; mapping requires a code page or "leave undecoded"; raw bytes kept |
| N7 | Profile A: R22 DATEIN `20260230`, R23 DATEIN `00000000`. Profile B: R22 DATEIN blank, R23 DATEIN bytes `2026AB10`, R24 DATEIN NULL. | Profile A: VALUE_MALFORMED on both (no zero-date convention), and VALUE_UNKNOWN holds R22 and R23. Profile B: R22 blank with no convention and R23 malformed are held by VALUE_UNKNOWN. R24 NULL under the null convention reads as open and raises NOT_ON_REPORT L-1024. |
| N8a | Profile A table with a field of type T; Profile B table with fields of types Y and B | UNSUPPORTED_FIELD_TYPE with descriptor locator; other fields read normally |
| N8b | Version bytes 0x32 (Profile B) and 0x8B (dBASE IV with memo) | UNSUPPORTED_VERSION; header shown, rows not interpreted |

## Layout

```
fixtures/
  ANSWER-KEY.sha256
  MANIFEST.sha256
  golden/cedar-street/
    ledger/            loans.csv catalogue.csv report-lines.csv decisions.json expected.json README.md
    profile-a/         TOOLS.DBF TOOLS.DBT LOANS.DBF LOANS.DBT expected-adapter.json
    profile-b/         TOOLS.DBF TOOLS.FPT LOANS.DBF LOANS.FPT expected-adapter.json
    report/            cedar-street-loans-2026-04-18.pdf
  variants/<ID>/       changed inputs, optional ledger/ and decisions.json, expected.json
  negative/<ID>/<profile>/  mutated inputs, expected-adapter.json, optional expected.json
tools/fixtures/        requirements.txt build_golden.py build_variants.py mutate_negatives.py build_report.py
                       verify_oracle.py verify_structure.py check_ledger.py check_answer_key.py
```

- `expected-adapter.json` holds per-profile adapter expectations: coverage, diagnostics with locators, and per-row deletion flag, field states and values.
- `expected.json` holds the profile-independent reconciliation expectations: decisions applied, dispositions by row, issues with state, comparison, label and roll-forward.
- `check_ledger.py` asserts the counts in the Expected results tables.
