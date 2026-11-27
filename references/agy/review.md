# Original AGY review excerpt

November 21, 2026. AGY CLI task task-mwpiiu0g-5c0253aba0. This is historical advisory output. For final dispositions, read [CONSULTATION.md](../../CONSULTATION.md).

## 1. Last Copy | Kiroween (Resurrection Track)

### 1. Strongest Refinement from Real Alternatives
* **Discarded Alternative A: Generic DBF-to-CSV/SQLite Transpiler.** File format dumps are commodities (e.g., Tembrica, `dbfread`). They carry zero domain empathy, ignore relational context across unlinked files, and fail to solve the actual community crisis: *unreturned active loans lost in legacy soft-deletions*.
* **Discarded Alternative B: Full Cloud Tool-Library SaaS Replacement.** Building an entire modern inventory system in a weekend diffuses engineering focus, resulting in shallow CRUD and a half-baked UI that no real custodian would adopt over existing open-source systems like Inventree.
* **Selected Flagship Direction: The Decommissioning & Forensic Reconciliation Console.** A client-side, air-gapped web console purpose-built for the final 48 hours of an antique database’s life. It ingests legacy binary databases, decodes binary deletion markers against physical paper audits, generates cryptographic lineage manifests, and issues a deterministic, signed migration packet for modern platforms.

```
+----------------------------------------------------------------------------------------------------+
|                                    LAST COPY CONSOLE (Web Worker)                                  |
|                                                                                                    |
|  [ Legacy DBF + DBT/FPT ] ---> [ Binary Dissector ] ---> [ Reconciliation Engine ] ---> [ Manifest ]|
|  [ Physical Audit Paper ] ---> [ Ledger Matcher   ]            | (Flags: 0x20/0x2A)        | (JSON) |
|                                                                v                           v        |
|                                                      [ Interactive Audit Grid ]   [ Printable Cert ]|
+----------------------------------------------------------------------------------------------------+
```

---

### 2. Trigger-to-Result Journey
1. **Trigger**: Custodian drops two binary files (`TOOLS.DBF` and `LOANS.DBT`) into the browser viewport.
2. **Ingestion & Autodetect**: The background Web Worker reads the header byte:
   * Identifies signature (`0x03` = dBASE III without memo; `0x83` = dBASE III+ with memo; `0x30`/`0xF5` = Visual FoxPro).
   * Parses column descriptor arrays and flags encoding discrepancies (e.g., DOS CP437 vs. Windows CP1252).
3. **Ghost Record Flagging**: The parser iterates record blocks. When encountering byte offset `0x00` of a record:
   * Detects `0x2A` (ASCII `*`, soft-deleted) vs `0x20` (ASCII space, active).
   * Cross-references loans marked `0x2A` that lack a corresponding return timestamp or ledger check.
4. **Discrepancy Triage**: The UI displays a dual-pane audit table. The left pane shows the raw record at byte offset `0x00004A20`; the right pane renders an interactive triage card: *"Tool #1042 (DeWalt 18V Hammer Drill) was marked deleted on 2004-03-12 but has no return receipt. Active loan ghost detected."*
5. **Reconciliation & Export**: Custodian confirms status via keyboard shortcuts (`[A]ctive`, `[R]eturned`, `[W]rite-Off`). The engine compiles a deterministic `migration-manifest.json` with SHA-256 source offsets, alongside a high-density, printable SVG/PDF Decommissioning Audit Certificate.

---

### 3. Architecture, Components, and Contracts

#### Component Hierarchy
* `DbfStreamScanner` (Web Worker): Zero-copy `ArrayBuffer` slice-and-decode engine.
* `MemoBlockResolver`: Dialect-aware memo address translator (`.DBT` fixed 512-byte blocks vs. `.FPT` variable 64-byte blocks).
* `ReconciliationStateStore`: In-memory CRDT-style reduction ledger capturing every user resolution with deterministic undo/redo.
* `AuditReportRenderer`: Printable vector report generator with QR-encoded cryptographic manifests.

#### Core Binary Invariant Contract
```typescript
interface DbfHeader {
  signature: 0x03 | 0x83 | 0x30 | 0xF5;
  lastUpdate: { year: number; month: number; day: number };
  recordCount: number;      // Bytes 4-7, 32-bit Little-Endian
  headerLength: number;     // Bytes 8-9, 16-bit Little-Endian
  recordLength: number;     // Bytes 10-11, 16-bit Little-Endian
  codePageMark: number;     // Byte 29 (Language driver ID)
}

interface ReconciledLoanRecord {
  sourceOffset: number;     // Hex byte address in source file
  isSoftDeleted: boolean;   // Record byte 0 === 0x2A
  payload: Record<string, string | number | boolean | null>;
  memoContent?: string;
  auditDisposition: 'CONFIRMED_ACTIVE' | 'ARCHIVED_RETURNED' | 'DISCREPANCY_UNRESOLVED';
  custodianAttestation?: { timestamp: string; note: string };
}
```

---

### 4. Severe Validity Risks & Discriminating Tests

#### Risk 1: Corrupted or Missing Memo Sidecar (`.DBT` / `.FPT`)
* *Failure Mechanism*: When memo files are missing or have broken 512-byte block counters, traditional DBF parsers throw unhandled EOF exceptions and abort the entire import, abandoning all tabular catalog and loan data.
* *Discriminating Test*: Construct a synthetic fixture (`corrupt_memo.dbf`) containing 50 records where field descriptor specifies type `'M'` (Memo), pointing to block indices `[0x04, 0x09, 0xFF, 0x1A]`, but supply a truncated 0-byte `.dbt` file.
* *Pass Criterion*: The scanner must parse 100% of the scalar catalog records, gracefully flag the memo field as `[UNREADABLE_MEMO_BLOCK_0xXX]`, append a non-fatal validation warning to the audit report, and permit full loan reconciliation of the remaining metadata.

#### Risk 2: Misinterpreting Soft Deletions (`0x2A`) as Returned Loans
* *Failure Mechanism*: In legacy Clipper/dBASE workflows, packing a database (`PACK`) required exclusive locks, so applications routinely flagged records with `0x2A` for removal during batch scripts, even if the tool was still checked out. Treating deleted records as "returned" causes active community assets to vanish from inventory.
* *Discriminating Test*: Feed a golden master fixture containing 20 records marked `0x2A` with `RETURN_DATE` blank and 20 records marked `0x20` with `RETURN_DATE` filled.
* *Pass Criterion*: The deterministic exception engine must halt automated import, isolate all 20 unreturned `0x2A` records in the "Ghost Loan Review Queue," and prevent manifest signing until each is explicitly resolved by the operator.

---

### 5. Hero Shot
The operator reaches the **"Decommissioning Sign-Off"** screen. On the left, a hex-dump inspector reveals the raw legacy bytes of the database with green and amber highlights mapping directly to the decoded records. On the right, the screen presents a clean, high-contrast summary: *"412 Tools Resurrected | 18 Ghost Loans Resolved | 0 Unaccounted Items"*. Clicking "Sign & Decommission" plays a mechanical stamping animation, locking the records and generating a browser-rendered, printable archival document containing an audit trail, hash signatures, and CSV/JSON export buttons.

---

### 6. Honest Judging Evidence & Compliance
* **Official Rules Reality**: Kiroween requires a functional URL, open-source repository, demo video under 3 minutes, and direct proof of Kiro IDE usage via the committed `.kiro` directory.
* **Verifiable `.kiro` Artifacts**:
  * `.kiro/specs/dbf-binary-spec.md`: Formal BNF grammar and byte layout definitions for dBASE III+ and FoxPro.
  * `.kiro/steering/decoding-invariants.md`: Explicit agent guidance mandating defensive parsing of `0x2A` deletion bytes and code-page fallbacks.
  * Integration tests executed and recorded inside Kiro's test runner, demonstrating property-based fuzzing of truncated DBF files.
* **Custodian Claims Boundary**: Explicitly frame the demo around a documented historical reference case (e.g., "Modeled after 1990s community workshop inventory structures"), using reproducible test fixtures. Avoid asserting unsubstantiated pilot or user-adoption numbers.

---
