# LC-01 AGY fixture review

Sanitized consultation. Conversation `466f892c-1a7b-4dcd-8526-2cfa0c153f45`, status SUCCESS, 123.0949394 seconds, 1 turn. Raw recommendations are advisory.

## Brief

```text
Review a synthetic archive fixture answer key before parser work. Use only this prompt. Do not read/write files, run shell commands, browse or call tools. Return concise findings with concrete expected results, and flag exact binary semantics for later verification.
Golden archive: sixteen clean open loans R01-R16, alias R17, duplicates R18/R19 sharing an ID, orphan R20 (catalogue row deleted), deleted R21 with no return, historical R22-R24. Printed legacy report has 18 row keys/attributes and omits R20/R21/R19. Review accepts alias and R18, excludes R19/R21, holds R20. Catalogue has 30 live, one deleted unreferenced excluded by policy, and one deleted referenced held. Expected possible open range [16,20] before review, [18,19] after, counting a shared loan ID once.
V2 date swap: only affected dates are R16 issue 05/04/26 and R22 return 05/04/26 with R22 issue 03/03/26, cutover May 31 and control April 18. Under DD/MM, R16 is on the report and R22 is not. Under MM/DD the control count stays 18, R16 becomes a post-control issue, R22 is open at control but historical by cutover. V3 moves cutover to May 2, adds R25 issued April 25 and R03 returned April 28. V5 changes only R18 issue-date bytes and expects only the duplicate resolution stale.
A Python writer dbf, Python reference reader dbfread, and structural negative assertions are proposed. dBASE III has DBT, blank return and undeclared CP850; bounded Visual FoxPro has FPT, nullable return and declared Windows-1252. Structural cases include malformed record lengths, truncated tail, over/under header count, absent/wrong-but-valid memo, missing DBT terminator/invalid FPT block, invalid dates and unsupported types.
Find (1) roll-forward/control vs cutover traps, (2) what must be explicit in the operator-ready answer key, (3) ways the proposed oracle can pass without proving null/deleted/memo semantics, and (4) recommended independent fixture checks. No existing tool use or implementation is being claimed.
```

## Response

### 1. Roll-Forward / Control vs. Cutover Traps

- **V2 Count-Invariance Masking Membership Flip (`DD/MM` vs. `MM/DD`)**
  - **Under `DD/MM`** (`05/04/26` = `2026-04-05`): `R16` (issued Apr 5) is open at both control (Apr 18) and cutover (May 31); `R22` (issued Mar 3, returned Apr 5) is already historical at both.
    - Control open set (`18`): `{R01..R16, R17, R18}`.
    - Cutover open range: `18` confirmed, `[18, 19]` post-review (`R20` held).
  - **Under `MM/DD`** (`05/04/26` = `2026-05-04`): `R16` becomes a **post-control issue** (absent on Apr 18 report, open at May 31 cutover), while `R22` is **open at control** (Apr 18) and **historical at cutover** (returned May 4 <= May 31).
    - Control open set (`18`): `{R01..R15, R17, R18, R22}` — **control count stays `18`** (`-R16 + R22 = 0`), and **cutover count/range stays `18` / `[18, 19]`** (`+R16 - R22 = 0`).
  - **Trap:** Any oracle or reconciliation checking only aggregate counts (`18` at control, `18` / `[18, 19]` at cutover) passes under the wrong date convention. Verification must assert **exact loan-ID membership** on the control report and explicit roll-forward sets (`post_control_issues`, `control_to_cutover_returns`).

- **V3 Zero-Net-Delta Roll-Forward Cancellation (`+1 - 1 = 0`)**
  - Moving cutover to **May 2** (`control = 2026-04-18`), adding `R25` (issued Apr 25), and returning `R03` (returned Apr 28) yields `+1 (R25)` and `-1 (R03)` between control and cutover.
  - **Concrete expected result (branched from Golden):**
    - Control open (`2026-04-18`): `18` (`{R01..R16, R17, R18}` — `R03` present, `R25` absent).
    - Cutover clean open (`2026-05-02`): `16` (`{R01, R02, R04..R16, R25}`).
    - Cutover pre-review range: `[16, 20]`; post-review confirmed: `18` (`{R01, R02, R04..R16, R17, R18, R25}`); post-review range: `[18, 19]` (`R20` held).
  - **Trap:** Every aggregate count (`18`, `[16, 20]`, `[18, 19]`) equals Golden. Only row-key assertions (`R03 ∉ cutover_open`, `R25 ∈ cutover_open`) and explicit delta lines (`+R25`, `-R03`) prove roll-forward logic executed.

- **Naive `return_date is not None` vs. `return_date <= cutover_date` Trap**
  - In Golden and V2 (cutover May 31), all return dates are `<= 2026-05-04`, so ignoring the cutover cutoff when checking `return_date` yields the same result as proper cutover comparison.
  - If V3 stacks on V2-`MM/DD` (`05/04/26` = May 4 > May 2 cutover):
    - `R16` (issued May 4) is **post-cutover** and must be excluded from May 2 open loans (`-1`), even though its return date is blank/null.
    - `R22` (returned May 4) is **still open at May 2 cutover** (`+1`), even though its return date is non-null.
    - Again the net count (`18 - 1 + 1 + 1 - 1 = 18`) hides double-errors unless row keys are checked.

- **Printed Report as Static Baseline Trap**
  - The legacy report reflects **control-date accepted live rows (`18`)**, omitting `R20` (orphan/held), `R21` (deleted), and `R19` (excluded duplicate). Reconciling cutover directly to the printed report without separating `(a)` post-control activity in `(control, cutover]` and `(b)` non-accepted archive rows (`R19`, `R20`, `R21`) creates false failures on `R25`/`R03` or false passes when deleted/held records leak in.

- **V5 Boundary-Crossing & Invalidation Scope Trap**
  - Mutating `R18`'s issue-date bytes must keep `R18` valid and within the same control/cutover period (`<= 2026-04-18`); otherwise it alters control/cutover status instead of marking **only** duplicate resolution stale.
  - Before re-review after V5, only `R18/R19` reverts from accepted (`[1, 1]`) to stale/unresolved (`[0, 1]`) while `R17` stays accepted (`1`), `R20` stays held (`[0, 1]`), and `R21` stays excluded (`0`), giving **`17` confirmed** and **`[17, 19]`** post-V5 (pre-review remains `[16, 20]`).

---

### 2. What Must Be Explicit in the Operator-Ready Answer Key

1. **Variant Lineage & Exact Date-Boundary Inequalities**
   - Explicitly declare whether **V3** branches from **Golden (V1)** or stacks on **V2** (`DD/MM` vs. `MM/DD`), and confirm **V5**'s base variant.
   - Specify exact inclusive/exclusive predicates at date `D` (`control = 2026-04-18`, `cutover = 2026-05-31` or `2026-05-02`): e.g., open at `D` iff `issue_date <= D` and (`return_date is blank/null` or `return_date > D`), and clarify same-day issue/return tie-breaking.
   - Clarify **how V2 encodes `05/04/26`**: native DBF `D` fields store unambiguous `YYYYMMDD` ASCII (`20260405` vs. `20260504`), so `DD/MM` vs. `MM/DD` swap exists either as two distinct DBF/report pairs, a `C`-type character date column holding `"05/04/26"`, or legacy report text parsing.

2. **Full Row-Level Ground Truth (`R01`–`R25` + 32 Catalogue Rows)**
   - For each loan `R01`–`R25`: shared/unique loan ID, catalogue FK, issue date, return date, deletion byte (`0x20` vs. `0x2A`), memo block/text, printed-report inclusion + exact key/attributes, pre-review bucket, post-review disposition, and per-variant status (`V1`, `V2-DD/MM`, `V2-MM/DD`, `V3`, `V5`).
   - Clarify what entity **`R17` aliases** (e.g., item/catalogue key vs. member/loan key) and the explicit alias mapping accepted by review.
   - Specify exact differences between **`R18` and `R19`** in Golden, exact original vs. mutated 8 bytes of **`R18` issue date in V5**, and whether staleness hashes **raw field bytes** vs. **parsed field values**.
   - Enumerate the 32 catalogue records: `30` live IDs, `1` deleted unreferenced ID (`0x2A`, excluded by policy), `1` deleted referenced ID (`0x2A`, referenced by `R20`, held).

3. **Concrete Set-Based Reconciliation Rules**
   - Replace/supplement count checks with exact ID sets for `control_open`, `cutover_open`, `post_control_issues`, `control_to_cutover_returns`, `post_cutover_excluded`, and deduplication rule ("shared loan ID counted once" when determining `[16, 20]`, `[18, 19]`, `[17, 19]`).

4. **Explicit Positive & Negative Binary Contracts**
   - Exact DBF version bytes, header LDID (`header[29]`), field descriptors, memo file pairing rules, non-ASCII test characters distinguishing CP850 vs. Windows-1252, and exact per-case failure triggers for all negative fixtures (especially what makes **"wrong-but-valid memo"** rejectable vs. merely returning different text).

---

### 3. Ways the Proposed Oracle (`dbf` + `dbfread` + Negative Assertions) Can Pass Without Proving Null / Deleted / Memo Semantics

1. **`dbfread` Silently Drops Deleted Records by Default**
   - Iterating `dbfread.DBF(...)` skips `0x2A`-flagged rows (`R21` and the 2 deleted catalogue rows) unless `.deleted` is explicitly read and asserted against `num_records - len(live)`.
   - Both a fixture accidentally missing `R21`/deleted catalogue rows and a parser ignoring deletion flags can pass live-record checks.

2. **Blank vs. Null Conflation (`0x20 * 8` vs. VFP `_NullFlags`)**
   - `dbfread` generally maps **both** dBASE III blank dates (`0x20 * 8`) and VFP SQL `NULL` dates (`_NullFlags` bitmask) to Python `None`.
   - If the `dbf` writer omits `_NullFlags` or writes plain spaces in VFP without setting the `_NullFlags` null bit (or if the parser ignores `_NullFlags` and only checks for spaces), `dbfread` returns `None` either way — passing without proving VFP nullable semantics.
   - Conversely, if a VFP `NULL` field has `_NullFlags` bit = `1` while the 8-byte `D` slot contains non-space bytes (e.g., stale date bytes or zeros), a parser that ignores `_NullFlags` fails while a space-only fixture hides the bug.

3. **Memo Blind Spots (`DBT` vs. `FPT`, Terminators, Wrong-but-Valid)**
   - **Wrong-but-valid memo:** DBF/DBT/FPT formats lack a cross-file table checksum/ID. Pairing table A's `.DBF` with another table's structurally valid `.DBT`/`.FPT` often succeeds without exception in `dbfread` if block offsets happen to lie within file bounds — passing "must fail" or failing to distinguish valid vs. swapped memo unless block validity or semantic content assertions detect it.
   - **Missing DBT terminator (`0x1A` / `0x1A 0x1A`):** If test memos are short (< 512 bytes) and block-remainder bytes are `0x00`/`0x1A`, or if `dbfread` hits EOF/padding without enforcing the DBT terminator, a missing-terminator negative test can silently return text instead of erroring. Multi-block (>512-byte) memos and non-`0x1A` trailing bytes inside the block are needed to expose terminator bugs.
   - **FPT pointer & block-type tolerance:** `dbfread` may tolerate non-standard FPT block headers or skip unused/null-pointer memos (`block == 0`) unless non-empty, multi-block, and empty-memo cases are all asserted on exact text.

4. **Header Codepage (`undeclared CP850` vs. `declared Windows-1252`) Illusion**
   - Passing explicit `encoding=` to `dbfread` masks whether `header[29]` (LDID) actually says `0x00` (undeclared) in dBASE III vs. Windows-1252 LDID in VFP.
   - Using ASCII-only or ASCII-compatible strings masks whether CP850 vs. Windows-1252 decoding actually ran (test strings must use bytes in `0x80..0xFF` that decode to different Unicode codepoints under CP850 vs. CP1252/Latin-1).

5. **Permissive Structural Behavior in `dbfread` & Writer Coupling (`dbf` -> `dbfread`)**
   - **Over/under header count:** Readers like `dbfread` frequently stop at `num_records` (ignoring extra trailing records when header count is **under**) or stop at EOF without error (when header count is **over**), masking header-vs-file-size mismatches.
   - **Truncated tail / missing EOF `0x1A` / unsupported types:** `dbfread` may return raw bytes for unsupported VFP types or tolerate missing `0x1A` EOF markers rather than rejecting them as the bounded-VFP parser spec requires.
   - **Single-writer monoculture:** `dbf` high-level APIs enforce valid dates/types and emit one dialect's header/padding/null-flag choices; invalid dates and malformed layouts won't be generated cleanly without raw binary patching, and `dbfread` reading `dbf` only tests `dbf`'s own conventions.

---

### 4. Recommended Independent Fixture Checks

1. **Direct Binary Header & Record-Geometry Verifier (`struct`/byte assertions, no `dbfread`)**
   - Assert exact bytes for `header[0]` (version/memo flag), `header[4:8]` (`num_records`), `header[8:10]` (`header_len`), `header[10:12]` (`record_len`), `header[29]` (LDID = `0x00` for dBASE III; expected CP1252 LDID for VFP), field descriptor array terminated by `0x0D`, and VFP 263-byte backlink block (if present).
   - Assert exact file-size identity for positive fixtures: `file_size == header_len + num_records * record_len (+ 1 if 0x1A EOF present)` and `record_len == 1 + sum(field_lengths)`.
   - Assert per-record byte `0` (`0x2A` for `R21` and the 2 deleted catalogue rows; `0x20` for all others) and verify `len(live) + len(deleted) == num_records`.

2. **Direct Binary Null, Date, Encoding & Memo Inspectors**
   - **dBASE III vs. VFP null check:** Verify dBASE III has no `_NullFlags` field and open loans contain exact `b'        '` (`0x20 * 8`). Verify VFP has the `_NullFlags` system field, nullable bit set on return date, `_NullFlags` bit = `1` on open loans, and include a test fixture where `_NullFlags` bit = `1` masks non-space bytes in the `D` slot (plus blank non-null if allowed).
   - **Encoding discrimination check:** Embed CP850-vs-CP1252-divergent byte sequences (`0x80..0xFF`) in both table fields and memos, verifying raw bytes match CP850 (dBASE III) and Windows-1252 (VFP) independently of `dbfread`.
   - **Raw `.DBT`/`.FPT` inspector:** Independently parse `.DBT` (512-byte blocks, next-free-block header, 10-byte space-padded ASCII pointers, exact terminator bytes, >=1 multi-block >512B memo) and `.FPT` (8-byte header, block size, `>I` type + `>I` byte length, >=1 multi-block memo), plus verify exact V5 byte-diff touches **only** the 8 bytes of `R18`'s issue date.

3. **Raw Byte-Mutator & Dual-Reader Negative Test Suite**
   - Generate all structural negative fixtures and V5 via deterministic byte patches from Golden, asserting exact byte diffs (`malformed record_len`, `truncated tail`, `over/under num_records`, `missing DBT`, `wrong-but-valid DBT/FPT`, `missing DBT terminator`, `invalid FPT block`, `invalid dates`, `unsupported field types`).
   - Run a **second independent strict reader** (or minimal spec-derived binary parser) alongside `dbfread` (with memo loading forced and `encoding=None` on VFP to verify header LDID detection), plus an independent verifier for the printed legacy report's 18 row keys/attributes.

---

### 5. Exact Binary Semantics Flagged for Later Verification

Because no local code, writer/reader libraries (`dbf`, `dbfread`), or spec files were inspected here, verify these exact binary details before parser work begins:
1. **DBF Version Byte (`header[0]`):** Exact expected byte(s) for dBASE III with `.DBT` (`0x83` vs. `0x03`) and bounded VFP (`0x30` vs. `0x31` vs. `0xF5`), plus whether VFP includes the 263-byte DBC backlink area in `header_len`.
2. **VFP LDID (`header[29]`):** Exact codepage byte declared for Windows-1252 (commonly `0x03`) and whether `dbf` writes it automatically.
3. **VFP Memo Pointer & Null Representation:** Whether bounded VFP stores memo pointers as 4-byte little-endian integers or 10-byte ASCII, what empty memo sentinel (`0` vs. spaces) is used, whether `_NullFlags` (`0x00` system column) is emitted by `dbf`, and whether blank non-null vs. `NULL` return dates can both occur.
4. **DBT Terminator & EOF Marker:** Whether dBASE III uses single `0x1A` or double `0x1A 0x1A` inside `.DBT` blocks (and whether `0x1A` DBF EOF marker is required or optional in positive fixtures vs. truncated-tail negative cases).
5. **Structural Negative Boundaries:** Exact list of allowed vs. unsupported VFP/dBASE field type tags, whether "wrong-but-valid memo" fails via block-offset/table-mismatch rules or content validation, and exact behavior of the installed `dbf`/`dbfread` versions on invalid dates and over/under `num_records`.
