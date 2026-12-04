# LC-01 and LC-02 format capability matrix

Updated 2026-12-04. The application supports Profile A (dBASE III PLUS) and Profile B (bounded Visual FoxPro). The two adapters and all their approved golden and negative fixture expectations passed at the 2026-11-26 update. Fallback B2 stays dormant because B has working independent fixtures, null and FPT coverage.

Kiro CLI authored the cases in [capabilities.test.ts](../../tests/formats/capabilities.test.ts). The December 3 run includes these cases and additional descriptor, unsupported-field and memo-pointer cases written through Antigravity CLI. [Verification](gates/lc-07-dec3-review.md)

## Source keys

| Key | Source |
|---|---|
| DBF-LOC | [Library of Congress DBF description](https://www.loc.gov/preservation/digital/formats/fdd/fdd000325.shtml) |
| VFP-71 | [Microsoft Visual FoxPro table structure, vs.71](https://learn.microsoft.com/en-us/previous-versions/visualstudio/foxpro/st4a0s68(v=vs.71)) |
| VFP-80 | [Microsoft Visual FoxPro table structure, vs.80](https://learn.microsoft.com/en-us/previous-versions/visualstudio/foxpro/st4a0s68(v=vs.80)) |
| VFP-Types | [Microsoft Visual FoxPro 9 CREATE TABLE field types](https://www.vfphelp.com/help/_5wn12pd5b.htm) |
| VFP-FPT | [Microsoft Visual FoxPro 9 memo structure](https://vfphelp.com/help/html/74f53aef-fd56-4f1a-a413-4f045922db21.htm) |
| VFP-CP | [Microsoft Visual FoxPro 9 code-page identifiers](https://www.vfphelp.com/vfp9/html/a3d7b0e0-8320-44b1-8983-17c30a78c6c4.htm) |
| DBF-writer | [dbf independent implementation](https://github.com/ethanfurman/dbf/blob/master/dbf/tables.py), including `_Db3Memo`, `retrieve_vfp_datetime`, and nullable descriptor indexing |
| DBF-reader | [dbfread field parser](https://github.com/olemb/dbfread/blob/master/dbfread/field_parser.py) and [memo reader](https://github.com/olemb/dbfread/blob/master/dbfread/memo.py) |
| FPC-DBT | [Free Pascal memo reader](https://sources.debian.org/src/fpc/3.0.0%2Bdfsg-11/fpcsrc/packages/fcl-db/src/dbase/dbf_memo.pas), `TDbaseMemoFile.GetBlockLen` and `GetNextFreeBlock` |
| VFP-Null | [blipper null-flag implementation](https://raw.githubusercontent.com/ha1tch/blipper/main/dbf/nullflags.go), including variable-field distinctions outside this build |
| OEM | [Microsoft CP437](https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/PC/CP437.TXT) and [CP850](https://www.unicode.org/Public/MAPPINGS/VENDORS/MICSFT/PC/CP850.TXT) mappings |
| Web | [WHATWG Encoding Standard](https://encoding.spec.whatwg.org/) |

## Layout and fields

| Profile | Capability | Status and boundary | Sources | Proof |
|---|---|---|---|---|
| A | Version 0x03 | Supported with no memo field. An M field in a 0x03 table is HEADER_INVALID. | DBF-LOC, VFP-71 | `tests/formats/capabilities.test.ts`: `R3 C12 version 0x03 without memo reads as Profile A`, `R3 C12 version 0x03 declaring an M field yields HEADER_INVALID` |
| A | Header terminator | Standard terminator at `headerLength - 1`, or one NUL after an aligned terminator at `headerLength - 2`. Any other shape is HEADER_INVALID at byte 8, length 2. Profile B accepts no NUL pad. | DBF-LOC | `tests/formats/capabilities.test.ts`: `R1 C5 accepts a single NUL after an aligned terminator`, `R1 C5 rejects non-recognized terminator shapes with the existing fault`, `R1 C5 padded header keeps declared-length checks`, `R1 C5 standard header unchanged`, `R1 C5 Profile B rejects a NUL pad`, `R1 C5 Property 1` to `Property 3` |
| A | Version 0x83 | Supported with DBT | DBF-LOC, VFP-71 | Golden A |
| B | Version 0x30 | Supported with fixed descriptors and FPT-capable memo fields | DBF-LOC, VFP-71 | Golden B |
| B | 0x31 and 0x32 | Explicit unsupported versions | DBF-LOC, DBF-reader | N8b (0x32); `tests/formats/capabilities.test.ts`: `R3 C12 version 0x31 yields no profile and one UNSUPPORTED_VERSION at byte 0 length 1` |
| B2 | Version 0xF5 | Dormant fallback | DBF-LOC, VFP-71 | Excluded from current adapters |
| Both | Header date, little-endian count and lengths, descriptor terminator, record flags and optional EOF | Supported. Retains complete records beyond declared count and unread tails. Invalid deletion flags remain unknown. A non-padding tail of at least one record width after EOF raises RECORD_AFTER_EOF. A tail made only of NUL or 0x1A padding stays in byte coverage without a record diagnostic. | VFP-71, DBF-writer | Golden A/B, N1, N2a–c, N5, randomized truncations, embedded EOF regression; `tests/formats/capabilities.test.ts`: `R2 C14a raises RECORD_AFTER_EOF for exactly one record width after EOF`, `R2 C14a does not raise RECORD_AFTER_EOF for recordLength - 1 bytes`, `R2 C14a second 0x1A inside the tail adds nothing`, `R2 C14a coverage shape unchanged`, `R2 C14a absent EOF with partial tail keeps TRUNCATED_RECORD only`, `R2 C14a unreadable table raises no RECORD_AFTER_EOF`, `R2 C14a Property 4` to `Property 7` |
| A | Descriptor name, type, length and decimals | Supported for bounded 32-byte descriptors. Record fields use cumulative widths. | DBF-writer, VFP-71 | Golden A, N2c |
| B | Descriptor displacement, flags, table flag, code page and backlink | Supported. The 263-byte backlink is retained as source evidence and is never traversed. | VFP-80, DBF-writer | Golden B, N2c, `R3 C12 VFP field displacement mismatch yields HEADER_INVALID` |
| Both | C | Raw character bytes are decoded by explicit code page at mapping time. Leading zeros are preserved. | DBF-writer, DBF-reader | Golden A/B, N6 |
| Both | N | Exact ASCII numeric representation. A redundant leading plus is dropped in both the plain and the exponent form; a minus is kept. Bare fractions and trailing points use the same decimal form as exponent input: `.5` and `.5e0` give `0.5`, and `5.` and `5.e0` give `5`. Unsupported representations stay malformed with bytes preserved. | DBF-writer, DBF-reader | Numeric decimal precision and exponent boundary regression; `tests/formats/capabilities.test.ts`: `R5 C14b decodeScalar drops a redundant plus and keeps minus and zeros`, `R5 C14b malformed bounds stay malformed`, `normalizes bare fractions and trailing points consistently with their exponent forms`, `R5 C14b Property 8`, `R5 C14b Property 9` |
| Both | D | Gregorian YYYYMMDD; spaces blank, zero dates and invalid calendar dates malformed | VFP-Types, DBF-reader | Golden A/B, N7 |
| Both | L | T/Y and F/N; question mark preserved as explicit unknown | DBF-writer, DBF-reader | `tests/formats/capabilities.test.ts`: `R3 C12 L field holding ? yields value unknown` |
| A | M | 10-byte decimal pointer padded with spaces. Blank, decimal zero, and ten NUL bytes are empty. | DBF-writer, DBF-reader | Golden A, N3, N4a–c, `R3 C12 Profile A memo pointer zero is treated as blank` and the NUL pointer case in `tests/formats/boundaries.test.ts` |
| A | DBT | 512-byte blocks, unsigned little-endian next-free bound. Scan to first 0x1A and retain whether a second follows. | DBF-writer, FPC-DBT, DBF-reader | Golden A, N4c, memo cap boundary |
| B | F | ASCII numeric, with the same exact-value contract as N | DBF-writer, DBF-reader | `R3 C12 F field dispatches as numeric in Profile B` |
| B | I | Four-byte signed little-endian integer, returned as a decimal string | VFP-Types, DBF-reader | Golden B |
| B | T | Two little-endian 32-bit counters. Julian day and milliseconds since midnight. Supports years 1–9999 and blank all-zero payload. | DBF-writer, DBF-reader | Golden B ADDED and CREATED byte checks; `tests/formats/capabilities.test.ts`: `R3 C12 T all-zero payload is blank`, `R3 C12 T first valid Julian day is year 1`, `R3 C12 T last valid day of year 9999`, `R3 C12 T one day past year 9999 is malformed`, `R3 C12 T Julian day 0 with non-zero milliseconds is malformed`, `R3 C12 T milliseconds equal to 86,400,000 are malformed` |
| B | M | Four-byte little-endian pointer. The numeric index is kept unsigned for diagnostics. dbf writes it signed and dbfread reads it unsigned; either interpretation rejects high-bit pointers under the size limits. | DBF-writer, DBF-reader | Golden B, N4a, high-bit pointer test |
| B | FPT | 512-byte header, big-endian next-free, size, type and payload length; text type 1 | VFP-FPT, DBF-reader | Golden B, N4a–c, three block sizes |
| B | _NullFlags | Fixed layouts use nullable descriptor order, LSB first. A null bit takes precedence over stored value bytes. Missing and unverifiable bitmaps stay null-unsupported. | DBF-writer, VFP-Null | Golden B, N7; `tests/formats/capabilities.test.ts`: `R3 C12 two nullable fields take null bits 0 to 7 and a further field reads bit 8 from the second _NullFlags byte when the bitmap is two bytes wide`, `R3 C12 one-byte _NullFlags yields null-unsupported with NULL_STATE_UNSUPPORTED for a field beyond bit 7` |
| A | F, I, T and other types outside C/N/D/L/M | Unsupported with raw field bytes and descriptor locator | DBF-writer, DBF-reader | N8a T and the Profile A F/I capability checks |
| B | Y, B, G, P, Q, V, W, binary C/M and other types outside C/N/F/D/L/I/T/M | Unsupported with raw field bytes and descriptor locator. Variable-width descriptors also disable fixed-layout null inference. | VFP-Types, VFP-Null | N8a Y/B; `tests/formats/capabilities.test.ts`: `R3 C12 V, Q or W field disables _NullFlags inference (V)`, `(Q)` and `(W)`; `R3 C12 G and P fields yield UNSUPPORTED_FIELD_TYPE and unsupported state`; `R3 C12 binary-flagged (0x04) C and M fields yield UNSUPPORTED_FIELD_TYPE` |

VFP-80 and vs.90 have conflicting version literals. Version dispatch follows VFP-71, DBF-LOC and the recorded fixture bytes. VFP-80 is used only where its layout is confirmed by the independent writer and fixtures.

## Applied code-page marks

Mark 0x00 means undeclared. Unsupported driver marks keep raw bytes and raise a diagnostic. The byte-level mapping checks are in `tests/formats/boundaries.test.ts`.

| Mark | Decoder | Sources | Proof |
|---|---|---|---|
| 0x00 | Operator selection or leave undecoded | VFP-CP, DBF-writer | Golden A, N6 |
| Unsupported marks (for example 0xFF) | CODEPAGE_UNSUPPORTED at byte 29, length 1, raw bytes unchanged | VFP-CP | `tests/formats/capabilities.test.ts`: `R3 C12 unsupported code-page mark raises CODEPAGE_UNSUPPORTED at byte 29 length 1` |
| 0x01 | CP437 | VFP-CP, OEM | All 256 vendor bytes |
| 0x02 | CP850 | VFP-CP, OEM | All 256 vendor bytes, Golden A user choice |
| 0x03 | Windows-1252 | VFP-CP, Web | Golden B, N6 |
| 0x04 | Macintosh Roman | VFP-CP, Web | Non-ASCII decoding vector |
| 0x65 | IBM866 | VFP-CP, Web | Non-ASCII decoding vector |
| 0x78 | Big5 | VFP-CP, Web | Two-byte decoding vector |
| 0x79 | EUC-KR | VFP-CP, Web | Two-byte decoding vector |
| 0x7A | GBK | VFP-CP, Web | Two-byte decoding vector |
| 0x7B | Shift_JIS | VFP-CP, Web | Two-byte decoding vector |
| 0x7C | Windows-874 | VFP-CP, Web | Non-ASCII decoding vector |
| 0x7D | Windows-1255 | VFP-CP, Web | Non-ASCII decoding vector |
| 0x7E | Windows-1256 | VFP-CP, Web | Non-ASCII decoding vector |
| 0x96 | Macintosh Cyrillic | VFP-CP, Web | Non-ASCII decoding vector |
| 0xC8 | Windows-1250 | VFP-CP, Web | Non-ASCII decoding vector |
| 0xC9 | Windows-1251 | VFP-CP, Web | Non-ASCII decoding vector |
| 0xCA | Windows-1254 | VFP-CP, Web | Non-ASCII decoding vector |
| 0xCB | Windows-1253 | VFP-CP, Web | Non-ASCII decoding vector |
| All remaining marks | Unsupported in this build | VFP-CP, Web | Unsupported mark assertions |

The writer normalizes the fixed header dates, resets Profile A's code-page mark to undeclared, and sets the Profile B memo bit. These normalizations are covered by physical checks. Consulting the reference reader alone cannot verify true VFP nulls; it exposes flag bytes but returns a populated DATEIN payload even when its null bit is set.
