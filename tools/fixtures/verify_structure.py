"""Check defining bytes independently of the generator and app."""
from struct import unpack_from

from dbfread import DBF

from corpus import GOLDEN, NEGATIVE, PROFILES, VARIANTS, read_json


def u16(data, index):
    return int.from_bytes(data[index:index + 2], "little")


def u32(data, index, byteorder="little"):
    return int.from_bytes(data[index:index + 4], byteorder)


def check_golden(directory, profile):
    visual = profile == "profile-b"
    answer = read_json(directory / "expected-adapter.json")["sources"]
    for filename, table in answer.items():
        file = directory / filename
        source = file.read_bytes()
        memo = file.with_suffix(".FPT" if visual else ".DBT").read_bytes()
        coverage = table["coverage"]
        start, width = table["headerLength"], table["recordLength"]
        assert source[0] == table["version"], file
        assert source[1:4] == bytes((126, 4, 18)), file
        assert source[28:30] == bytes((table["memoTableFlag"], table["codePageMark"])), file
        assert unpack_from("<IHH", source, 4) == (coverage["declaredRows"], start, width), file
        assert source[32 + 32*len(table["fields"]):start] == b"\r" + bytes(263 if visual else 0), file
        for index, field in enumerate(table["fields"]):
            desc = source[32+32*index:64+32*index]
            assert (desc[:11].rstrip(b"\0").decode(), chr(desc[11]), desc[16], desc[18]) == (
                field["name"], field["type"], field["length"], field["flags"],
            ), (file, field["name"])
            if visual:
                assert u32(desc, 12) == field["offset"], (file, field["name"])
        assert source[start + coverage["observedRows"]*width:] == (b"" if visual else b"\x1a"), file
        assert u32(memo, 0, "big" if visual else "little") == table["memo"]["nextFreeBlock"], file
        if visual:
            assert int.from_bytes(memo[6:8], "big") == table["memo"]["blockSize"], file
        for row in table["rows"]:
            assert source[row["start"]] == row["deletionByte"], (file, row["ordinal"])
            for name, field in row["fields"].items():
                offset, length = field["start"], field["length"]
                assert source[offset:offset+length].hex() == field["rawHex"], (file, row["ordinal"], name)
                if "memo" not in field:
                    continue
                block = field["memo"]
                text = block["expectedText"].encode("cp1252" if visual else "cp850")
                at = block["payloadStart"]
                assert memo[at:at+len(text)] == text, (file, row["ordinal"], name)
                if visual:
                    assert (u32(memo, at-8, "big"), u32(memo, at-4, "big")) == (1, len(text)), file
                else:
                    assert memo[at+len(text):at+len(text)+2] == b"\x1a\x1a", file
    return answer


def text_memos(path, visual):
    reader = DBF(str(path), encoding=None if visual else "cp850")
    return [row["NOTES"] for row in reader]


def check_negative(case_dir, profile, baseline):
    e = read_json(case_dir / "expected-adapter.json")
    case, filename = e["fixture"], e["source"]
    visual = profile == "profile-b"
    original_path = GOLDEN / profile / filename
    target = case_dir / filename
    source, original = target.read_bytes(), original_path.read_bytes()
    suffix = ".FPT" if visual else ".DBT"
    companion, original_memo = target.with_suffix(suffix), original_path.with_suffix(suffix).read_bytes()
    memo = companion.read_bytes() if companion.is_file() else None
    table = baseline[filename]
    coverage = e["coverage"]
    assert len(source) == (
        table["headerLength"] + coverage["observedRows"]*u16(source, 10)
        + coverage["unreadTailBytes"] + int(coverage["eofMarker"] == "present")
    ), target
    assert u32(source, 4) == coverage["declaredRows"], target
    assert coverage["beyondDeclared"] == max(0, coverage["observedRows"]-coverage["declaredRows"]), target
    assert coverage["missingRows"] == max(0, coverage["declaredRows"]-coverage["observedRows"]), target
    memo_offset, memo_width = (53, 4) if visual else (41, 10)

    def row(n):
        return table["rows"][n-1]["start"]

    def pointer(n):
        start = row(n) + memo_offset
        return u32(source, start) if visual else int(source[start:start+memo_width].strip() or b"0")

    def unchanged_except(*spans):
        assert len(source) == len(original), target
        allowed = {i for start, width in spans for i in range(start,start+width)}
        assert all(at in allowed for at, (left, right) in enumerate(zip(source, original)) if left != right), target

    if case == "N1":
        assert len(source) == row(20)+10 and source == original[:len(source)], target
    elif case in ("N2a","N2b"):
        end = e["changes"]["eofMarkerAt"]
        assert source[:4] == original[:4] and source[8:end] == original[8:end] and source[end:] == b"\x1a", target
        assert [source[row(n)] for n in (23,24)] == [0x20,0x20], target
    elif case == "N2c":
        unchanged_except((10,2))
        assert u16(source,10) == table["recordLength"]+1, target
    elif case == "N3":
        assert source == original and memo is None, target
        assert [n for n in range(1,25) if pointer(n)] == e["changes"]["memoMissingOrdinals"], target
    elif case == "N4a":
        unchanged_except((row(20)+memo_offset,memo_width))
        assert pointer(20) > u32(original_memo, 0, "big" if visual else "little"), target
    elif case == "N4b":
        assert source == original and memo != original_memo, target
        assert memo[:8] == original_memo[:8], target
        differing = [n for n, (left,right) in enumerate(zip(text_memos(original_path, visual),text_memos(target, visual),strict=True),start=1) if left != right]
        assert differing == e["changes"]["differentMemoOrdinals"], target
    elif case == "N4c":
        if visual:
            assert source == original, target
            block = pointer(7)*table["memo"]["blockSize"]
            assert u32(memo,block,"big") == 7 and u32(original_memo,block,"big") == 1, target
            assert memo[:block] == original_memo[:block] and memo[block+4:] == original_memo[block+4:], target
        else:
            unchanged_except((row(7)+memo_offset,memo_width))
            block = pointer(7)
            assert block == u32(original_memo,0) and u32(memo,0) == block+1, target
            assert memo[4:len(original_memo)] == original_memo[4:], target
            assert len(memo) == 512*(block+1) and b"\x1a" not in memo[512*block:], target
    elif case == "N5":
        unchanged_except((row(10),1))
        assert source[row(10)] == 42 and original[row(10)] == 32, target
    elif case == "N6":
        unchanged_except((29,1))
        assert source[29] == 0 and source[row(14)+8] == e["changes"]["highBitByte"], target
    elif case == "N7":
        if visual:
            unchanged_except((row(22)+29,8),(row(23)+29,8),(row(24)+57,1))
            assert source[row(22)+29:row(22)+37] == b" "*8 and source[row(22)+57]&1 == 0, target
            assert source[row(23)+29:row(23)+37] == b"2026AB10" and source[row(23)+57]&1 == 0, target
            assert source[row(24)+29:row(24)+37] == b"20260415" and source[row(24)+57]&1 == 1, target
        else:
            unchanged_except((row(22)+29,8),(row(23)+29,8))
            assert source[row(22)+29:row(22)+37] == b"20260230", target
            assert source[row(23)+29:row(23)+37] == b"00000000", target
    elif case == "N8a":
        offsets = {name:43+32*i for i,field in enumerate(table["fields"]) for name in (field["name"],)}
        fields = e["changes"]["fieldTypes"]
        unchanged_except(*((offsets[name],1) for name in fields))
        assert all(chr(source[offsets[name]]) == kind for name,kind in fields.items()), target
    elif case == "N8b":
        unchanged_except((0,1))
        assert source[0] == e["changes"]["version"], target
    else:
        raise ValueError(f"Unexpected negative fixture: {case}")

    if case not in ("N3","N4b","N4c"):
        assert memo == original_memo, target


def main():
    case_count = 0
    for profile in PROFILES:
        baseline = check_golden(GOLDEN / profile, profile)
        for directory in sorted(NEGATIVE.glob(f"*/{profile}")):
            check_negative(directory, profile, baseline)
            case_count += 1
        base_path = GOLDEN / profile / "LOANS.DBF"
        base = base_path.read_bytes()
        v5 = (VARIANTS / "V5" / profile / "LOANS.DBF").read_bytes()
        at = baseline["LOANS.DBF"]["rows"][17]["fields"]["DATEOUT"]["start"]
        assert base[at:at+8] == b"20260409" and v5[at:at+8] == b"20260410", profile
        assert base[:at] == v5[:at] and base[at+8:] == v5[at+8:], profile
    assert case_count == 26, case_count
    print("Structure passed every golden field, 26 negative cases and the two V5 byte diffs.")


if __name__ == "__main__":
    main()
