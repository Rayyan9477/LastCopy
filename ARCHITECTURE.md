# Last Copy architecture

This document owns components, format profiles, persistence, egress and security. Entities, digests, codes and labels live in [DATA-FLOW.md](DATA-FLOW.md).

## Platform choice

Last Copy is a local-first static web application: TypeScript, React and Vite, with a dedicated Web Worker for file reading. The bundle and the original demo fixtures are served over HTTPS. User files are processed only in the browser.

| Option | Verdict |
|---|---|
| Python CLI with dbfread exporting CSV | Simplest parser, but no functional URL for judges and no review interface for a volunteer. Used as the **test oracle** (FIXTURES.md). |
| Desktop app (Tauri or Electron) | Install friction for judges and custodians. Rejected. |
| Server with file upload | Moves borrower data off the device. Rejected. |
| **Static web app + worker + portable case file** | Private, judgeable by URL, one review-state format. **Chosen.** |
| IndexedDB as the primary review store | Partial writes, multi-tab conflicts, schema migrations and data at rest. Demoted to an autosave copy of the case file. |

## Components

| Component | Owns | Source of truth | Recovery |
|---|---|---|---|
| Format adapters (`src/formats/`) | Pure functions: bytes to rows, coverage and diagnostics for Profiles A and B, plus memo readers and code-page tables. They run in Node tests and in the worker. | Source bytes (immutable) | Deterministic rerun |
| Worker host (`src/worker/`) | Bounded `File.slice` reads, SHA-256, adapter dispatch, transfer of `ArrayBuffer`s, cancellation by `worker.terminate()` | None | Rerun; results tagged with basisDigest and nonce |
| Domain (`src/domain/`) | Pure reducer: mapping, normalization, reconciliation rules, issues, decision validity, roll-forward, release labels and export gates | Case document (all human inputs) | Recompute from sources plus the case document |
| Control evidence (`src/evidence/`) | Rendering report pages; text-layer and optional OCR proposals; confirmed ControlLines | Report bytes plus confirmed ControlLines | Re-transcribe; citing decisions go stale |
| Case store (`src/persistence/`) | Serializing the case document to a downloadable case file; optional autosave of the same document | The case file | Load the last good revision, or open a downloaded case file |
| Export and verify (`src/export/`, `src/verify/`) | Pure: case document plus observations to release bundle and manifest; integrity and replay checks | Derived | Regenerate; past releases stay immutable |
| UI (`src/ui/`) | Displays domain state: setup, review, release, verify and proof pages | None | None |
| Demo mode | Bundled Cedar Street case, isolated from user cases, resettable | Bundled fixtures | Reset |

```mermaid
flowchart LR
  F[Selected files] --> W[Worker: bounded reads, sha256, adapters]
  W --> O[Row observations, coverage, diagnostics]
  R[Printed report] --> E[Control evidence: confirmed ControlLines]
  O --> M[Mapping and normalization]
  M --> Q[Reconciler and rules]
  E --> Q
  Q --> U[Review workbench]
  U --> C[Case document: mapping, scope, dates, lines, decisions]
  C --> Q
  Q --> X[Release bundle and manifest]
  C --> K[Case file download and autosave]
```

Comparability, labels and export gates are decided in the domain layer and only displayed by the UI.

## Format profiles

Profile detection uses the version byte together with descriptor and length checks, never the file extension. Every value below is confirmed in LC-01 against two sources and a fixture, and recorded in `docs/proof/capabilities.md`. Values marked *verify* still need that confirmation.

### Common table layout (both profiles)

- Header: byte 0 version; bytes 1-3 last update (YYMMDD); bytes 4-7 record count (uint32 little-endian); bytes 8-9 header length (uint16 LE); bytes 10-11 record length including the deletion byte (uint16 LE); field descriptors of 32 bytes each from byte 32; terminator 0x0D.
- Records start at the header length. The first byte of each record is the deletion byte: 0x20 active, 0x2A deleted; any other value raises INVALID_DELETION_BYTE. An optional 0x1A follows the last record.
- Before allocating, the adapter checks claimed lengths against physical size. It accounts for every complete record and counts the bytes of any partial record.

### Profile A: dBASE III PLUS

- Version 0x03 (no memo) or 0x83 (DBT memo).
- Descriptor: name in bytes 0-10, type in byte 11, length in byte 16, decimals in byte 17.
- Supported types: C, N, D (8 ASCII bytes YYYYMMDD), L, M (10 ASCII digits giving a DBT block number; blank means no memo).
- DBT memo: 512-byte blocks. Block 0 holds the next free block as uint32 LE. Independent dbf and Free Pascal implementations and the golden DBT confirm the bound. Memo text starts at block × 512 and ends at the first 0x1A, matching dbfread. The adapter records whether a second 0x1A follows. Traversal is bounded by file size, the next free block and a maximum memo length.
- Code page: the code-page byte (byte 29) is usually 0, meaning undeclared.

### Profile B: Visual FoxPro (bounded)

- Version 0x30. Versions 0x31 (autoincrement) and 0x32 (varchar, varbinary or blob) are recognized and reported UNSUPPORTED_VERSION in this build.
- Header byte 28 holds table flags (0x02 means the table has a memo). Byte 29 is the code-page mark. A 263-byte backlink follows the 0x0D terminator.
- Descriptor: displacement in bytes 12-15, length 16, decimals 17, flags 18 (0x01 system, 0x02 nullable, 0x04 binary).
- Supported types: C, N, F, D, L, I (int32 LE), T (8 bytes: two little-endian integers for Julian day and milliseconds since midnight), M (four-byte little-endian block number into the FPT). The bounded adapter preserves a high-bit memo index as unsigned evidence while rejecting it as out of range.
- Nulls: for fixed layouts, the hidden system field `_NullFlags` holds one bit per nullable descriptor, in order from the low bit. Null has precedence over stored bytes. The structural oracle verifies the bitmap separately from dbfread. A missing or unverifiable bitmap yields null-unsupported (NULL_STATE_UNSUPPORTED).
- FPT memo: 512-byte header with the next free block at bytes 0-3 and the block size at bytes 6-7, both big-endian. A memo block sits at block × block size: bytes 0-3 type (big-endian; 1 text, 0 picture), bytes 4-7 length (big-endian), then the data.
- Unsupported types, reported with a descriptor locator: Y, B, G, P, Q, V, W and binary-flagged C or M.

### Fallback profile B2: FoxPro 2.x

Version 0xF5 with an FPT memo, using dBASE-style descriptors. It is used only if LC-01 cannot produce or verify Profile B fixtures; its type set is confirmed in LC-01.

### Memo pairing

DBT and FPT headers carry no identifier of their table, so pairing cannot be proven from bytes. Pairing states:

- `missing`;
- `inconsistent`: pointers out of range, invalid block headers or absent terminators;
- `structurally-consistent`: checks pass, content not confirmed;
- `confirmed`: the operator spot-checked memos against their rows.

A decision citing memo text needs `confirmed` pairing, or it raises MEMO_PAIRING_UNVERIFIED.

### Code pages

| Mark | Code page | Decoder |
|---|---|---|
| 0x01 | CP437 (US MS-DOS) | Bundled 128-entry table |
| 0x02 | CP850 (International MS-DOS) | Bundled 128-entry table |
| 0x03 | Windows-1252 | `TextDecoder` |
| Other marks with a WHATWG decoder (for example 0xC8 Windows-1250, 0x65 IBM866) | As listed by Microsoft | `TextDecoder` |
| 0x00 | Undeclared | Operator chooses a code page or "leave undecoded" |
| Anything else | Unsupported | Raw bytes kept; CODEPAGE_UNSUPPORTED |

Browsers implement only the WHATWG Encoding Standard, which includes IBM866 but neither CP437 nor CP850, so those two tables ship with the app and are tested against published mappings. Text stays undecoded in the adapter; decoding happens during mapping. When a source has no byte at or above 0x80, the UI states that the code page affects no value.

### Source conflicts

The Visual FoxPro "Table File Structure" renders conflicting version bytes 0x2F, 0x8A and 0xFA for v=vs.80 and v=vs.90. The vs.71 page agrees with the Library of Congress description for 0x03, 0x83, 0xF5 and 0x30. The Library of Congress description also lists 0x31 and 0x32. Detection follows the latter, confirmed by fixtures. dBASE III has no official public specification (Library of Congress: earlier versions are documented unofficially), so Profile A rests on independent implementations plus fixtures. The [dBASE 7 reference](https://www.dbase.com/KnowledgeBase/int/db7_file_fmt.htm) describes a later variant and is not used for Profile A.

## Bounded parsing and performance

Intake limits are 100 MiB per input, 250 MiB total selected input, 100,000 physical rows and 350,000 field observations per table, and 64 KiB per memo payload. The [LC-02 measurements](docs/proof/performance.md) explain why row and descriptor counts both constrain retained memory. The worker transfers `ArrayBuffer`s rather than object graphs and decodes field values lazily. SHA-256 uses `crypto.subtle.digest`; a streaming hash library is added only if the calibrated limit requires it. The worker can always be terminated, and a terminated run publishes nothing. Worker isolation is never the only safety control.

## Persistence

- The **case file** (`*.lastcopy-case.json`) holds the review state: basis, mapping, ControlLines, decisions, policies, cited excerpts and app build. Save downloads it; open loads it; a second operator uses it.
- **Autosave** is opt-in. It writes the same document to IndexedDB in one readwrite transaction per commit. The write succeeds only if the stored revision equals the expected parent revision, and uses strict durability where the browser supports it.
- A Web Lock per case allows a single writer. Other tabs open the case read-only.
- Original binaries are never persisted. Reopening requires reattaching originals, matched by sha256 and role. A file with a different hash can only become a new source, which creates a new basis.
- The UI shows which categories are stored locally. Cited excerpts may include member numbers. Delete and download controls are always available.
- If autosave fails (quota, private mode, eviction), review continues in memory with a banner prompting the user to download the case file.

## Egress and security

- Content security policy: `default-src 'self'; script-src 'self'; style-src 'self'; worker-src 'self' blob:; img-src 'self' blob: data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`, with no `unsafe-eval`. Fonts and PDF.js assets are self-hosted. There is no telemetry.
- The claim "user files never leave the browser" stands only with its evidence: a Playwright run that records zero network requests after app load across import, review and export.
- PDF.js is pinned to the 6.x version in the lockfile. The `isEvalSupported: false` option has no effect in pdfjs-dist 6.5.438. Two other protections apply: the 6.x build has no `eval` or `new Function` font path, and the production CSP omits `unsafe-eval`. Report intake disables XFA and treats the PDF as read-only visual and text evidence.
- The app never runs legacy programs, macros or binaries from an archive.
- Generated HTML (handoff, verification sheet) escapes source text and contains no scripts.
- Fingerprints establish identity within a review, not file authenticity. Signatures and notarization are outside this design.

## Reproducibility

The manifest records the app version and a build fingerprint over project source bytes, the dependency lock, build configuration and bundled Cedar Street inputs. This fingerprint identifies the local build independently of a commit ID. Integrity checks work from the bundle alone. Replay needs the originals and the recorded build. Past releases stay immutable historical records.

## Sources

Checked 2026-11-25:

- Microsoft Learn, Visual FoxPro: [Table File Structure](https://learn.microsoft.com/en-us/previous-versions/visualstudio/foxpro/st4a0s68(v=vs.80)), [Memo File Structure (.FPT)](https://learn.microsoft.com/en-us/previous-versions/visualstudio/foxpro/8599s21w(v=vs.80)), [Code Pages Supported by Visual FoxPro](https://learn.microsoft.com/en-us/previous-versions/visualstudio/foxpro/8t45x02s(v=vs.80)).
- [Library of Congress: dBASE Table File Format](https://www.loc.gov/preservation/digital/formats/fdd/fdd000325.shtml).
- [dbfread documentation](https://dbfread.readthedocs.io/en/latest/introduction.html) and [memo reader source](https://github.com/olemb/dbfread/blob/master/dbfread/memo.py).
- [dbf on PyPI](https://pypi.org/project/dbf/), which reads and writes dBASE III, Clipper, FoxPro and Visual FoxPro tables including memos and nulls, but not autoincrement or varchar.
- [WHATWG Encoding Standard](https://encoding.spec.whatwg.org/).
- [PDF.js advisory GHSA-wgrm-67xf-hhpq](https://github.com/mozilla/pdf.js/security/advisories/GHSA-wgrm-67xf-hhpq).


