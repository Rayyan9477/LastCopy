# LC-01 and LC-02 format capability matrix

Updated 2026-11-26. The application supports Profile A (dBASE III PLUS) and Profile B (bounded Visual FoxPro). The two adapters and all their approved golden and negative fixture expectations pass. Fallback B2 stays dormant because B has working independent fixtures, null and FPT coverage.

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
| A | Version 0x03 | Supported with no memo field | DBF-LOC, VFP-71 | Independent scalar probe |
| A | Version 0x83 | Supported with DBT | DBF-LOC, VFP-71 | Golden A |
| B | Version 0x30 | Supported with fixed descriptors and FPT-capable memo fields | DBF-LOC, VFP-71 | Golden B |
| B | 0x31 and 0x32 | Explicit unsupported versions | DBF-LOC, DBF-reader | N8b (0x32); version dispatch for 0x31 |
| B2 | Version 0xF5 | Dormant fallback | DBF-LOC, VFP-71 | Excluded from current adapters |
| Both | Header date, little-endian count and lengths, descriptor terminator, record flags and optional EOF | Supported. Retains complete records beyond declared count and unread tails. Invalid deletion flags remain unknown. | VFP-71, DBF-writer | Golden A/B, N1, N2a–c, N5, randomized truncations, embedded EOF regression |
| A | Descriptor name, type, length and decimals | Supported for bounded 32-byte descriptors. Record fields use cumulative widths. | DBF-writer, VFP-71 | Golden A, N2c |
| B | Descriptor displacement, flags, table flag, code page and backlink | Supported. The 263-byte backlink is retained as source evidence and is never traversed. | VFP-80, DBF-writer | Golden B, N2c |
| Both | C | Raw character bytes are decoded by explicit code page at mapping time. Leading zeros are preserved. | DBF-writer, DBF-reader | Golden A/B, N6 |
| Both | N | Exact ASCII numeric representation. Unsupported representations stay malformed with bytes preserved. | DBF-writer, DBF-reader | Independent signed decimal scalar probe |
| Both | D | Gregorian YYYYMMDD; spaces blank, zero dates and invalid calendar dates malformed | VFP-Types, DBF-reader | Golden A/B, N7 |
| Both | L | T/Y and F/N; question mark preserved as explicit unknown | DBF-writer, DBF-reader | Independent true/false scalar probe |
| A | M | 10-byte decimal pointer, padded with spaces; blank or zero is empty | DBF-writer, DBF-reader | Golden A, N3, N4a–c |
| A | DBT | 512-byte blocks, unsigned little-endian next-free bound. Scan to first 0x1A and retain whether a second follows. | DBF-writer, FPC-DBT, DBF-reader | Golden A, N4c, memo cap boundary |
| B | F | ASCII numeric, with the same exact-value contract as N | DBF-writer, DBF-reader | Independent signed scalar probe |
| B | I | Four-byte signed little-endian integer, returned as a decimal string | VFP-Types, DBF-reader | Golden B |
| B | T | Two little-endian 32-bit counters. Julian day and milliseconds since midnight. Supports years 1–9999 and blank all-zero payload. | DBF-writer, DBF-reader | Golden B ADDED and CREATED byte checks |
| B | M | Four-byte little-endian pointer. The numeric index is kept unsigned for diagnostics. dbf writes it signed and dbfread reads it unsigned; either interpretation rejects high-bit pointers under the size limits. | DBF-writer, DBF-reader | Golden B, N4a, high-bit pointer test |
| B | FPT | 512-byte header, big-endian next-free, size, type and payload length; text type 1 | VFP-FPT, DBF-reader | Golden B, N4a–c, three block sizes |
| B | _NullFlags | Fixed layouts use nullable descriptor order, LSB first. A null bit takes precedence over stored value bytes. Missing and unverifiable bitmaps stay null-unsupported. | DBF-writer, VFP-Null | Golden B, N7, independent two-nullable-field probe |
| A | F, I, T and other types outside C/N/D/L/M | Unsupported with raw field bytes and descriptor locator | DBF-writer, DBF-reader | N8a T |
| B | Y, B, G, P, Q, V, W, binary C/M and other types outside C/N/F/D/L/I/T/M | Unsupported with raw field bytes and descriptor locator. Variable-width descriptors also disable fixed-layout null inference. | VFP-Types, VFP-Null | N8a Y/B; unsupported behavior retained for other tags |

VFP-80 and vs.90 have conflicting version literals. Version dispatch follows VFP-71, DBF-LOC and the recorded fixture bytes. VFP-80 is used only where its layout is confirmed by the independent writer and fixtures.

## Applied code-page marks

Mark 0x00 means undeclared. Unsupported driver marks keep raw bytes and raise a diagnostic. The byte-level mapping checks are in `tests/formats/boundaries.test.ts`.

| Mark | Decoder | Sources | Proof |
|---|---|---|---|
| 0x00 | Operator selection or leave undecoded | VFP-CP, DBF-writer | Golden A, N6 |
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
