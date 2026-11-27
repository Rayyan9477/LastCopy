# LC-01 AGY oracle review

Sanitized consultation. Conversation `c31a6483-f97c-461f-9b06-d9f722645244`, status SUCCESS, 14.5005198 seconds, 1 turn. Raw recommendations are advisory.

## Brief

```text
Review a narrow synthetic fixture verification design. Answer only from this prompt; no files, shell, tools or browsing. Return at most 500 words. Verified local observations: independent dbf writer emits Visual FoxPro 0x30, 263 backlink bytes, DATEIN nullable descriptor flag 0x02, _NULLFLAGS FF for NULL and FE for blank/date, no DBF EOF marker; dbfread returns both blank and NULL date bytes as None and returns date 2026-04-18 if the populated date bytes are under a still-set null bit. Writer emits dBASE III 0x83/DBT 512 blocks with a little-endian next-free counter, a double 1A terminator, and CP850 mark 0x02 before fixture-normalization to 0x00. Both writers preserve the physical deletion byte and dbfread exposes .deleted separately. The wrong-but-valid memo control needs unchanged pointer geometry but different note text. For a missing-terminator negative affecting one DBT field only, we propose pointing a single row at an appended final block with no 1A up to EOF; any prior referenced blocks remain untouched.
Please check the proposed oracle split (dbfread typed values and raw flag checks) and this DBT mutation. Identify the two most important fixture assertions still missing, one safety/correctness trap around format bounds, and the smallest useful change. Treat numeric format assertions as observations on these writer probes only. Distinguish project decisions from questions for remaining primary evidence.
```

## Response

### Oracle Split & DBT Mutation Check
*Note: Numeric format values below (`0x30`, `263`, `0x02`, `FF`/`FE`, `0x83`, `512`, `1A`, `0x00`) are treated strictly as observations on these writer probes.*

- **Oracle split (`dbfread` + raw flag checks):** Sound and required. `dbfread` collapses both blank and NULL date bytes to `None`, surfaces `2026-04-18` even when populated date bytes sit under a still-set null bit, and separates `.deleted` from field values. Combining `dbfread` typed values with raw checks on `_NULLFLAGS`, the `DATEIN` nullable descriptor (`0x02`), and the physical deletion byte closes these blind spots.
- **DBT missing-terminator mutation:** Viable for isolating one field, because prior referenced blocks keep their double-`1A` terminators untouched. However, pointing a row at an appended final block alters that row’s memo pointer and interacts with the DBT header’s little-endian next-free block counter and EOF alignment.

### Two Most Important Missing Fixture Assertions
1. **Wrong-but-valid memo control invariant:** Assert that the control row’s raw memo pointer bytes (block geometry) match the baseline exactly while its decoded memo text differs and remains double-`1A` terminated—proving the consumer reads memo content rather than only checking pointer presence.
2. **DBT header next-free counter & block alignment:** Assert the little-endian next-free block counter in the DBT header and verify the appended final block starts on a `512`-byte boundary without colliding with prior blocks.

### Safety / Correctness Trap Around Format Bounds
**DBT EOF-padding vs. `512`-byte block bounds:** On the missing-terminator negative, if the appended final block is not `512`-byte aligned (or is zero-padded to `512` bytes), a block-oriented reader may either fail a short read before detecting the missing `1A 1A` or include trailing padding bytes in the memo value. Likewise, leaving the DBT next-free counter stale relative to EOF can trigger a header-bounds failure instead of testing the missing terminator.

### Smallest Useful Change
Add raw-byte assertions in the fixture verifier checking: (a) identical DBF memo pointer bytes with different `1A 1A`-terminated text on the wrong-but-valid control, and (b) DBT header next-free block counter consistency and `512`-byte boundary alignment on the appended-block negative.

### Project Decisions vs. Remaining Primary-Evidence Questions
**Project decisions:**
- Splitting the oracle into `dbfread` typed values plus raw byte/flag checks.
- Normalizing the CP850 mark from `0x02` to `0x00` in fixtures.
- Accepting VFP `0x30` fixtures without a DBF EOF marker.
- Isolating the missing-terminator negative to one row pointing to an appended final DBT block.

**Questions for remaining primary evidence:**
- How does the system under test resolve populated date bytes under a set `_NULLFLAGS` null bit (`None` vs. `2026-04-18`)?
- Does the target reader validate the DBT next-free block counter against file size, and require `512`-byte-aligned EOF on the unterminated block?
- Does normalizing `0x02` to `0x00` alter character decoding in the target reader?
