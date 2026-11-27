"""Create the documented negative fixtures by patching only their defining bytes."""
from pathlib import Path
from struct import pack_into, unpack_from
from tempfile import TemporaryDirectory
import argparse

from build_golden import build_table
from corpus import GOLDEN, LEDGER, NEGATIVE, PROFILES, read_rows

CASES = ("N1", "N2a", "N2b", "N2c", "N3", "N4a", "N4b", "N4c", "N5", "N6", "N7", "N8a", "N8b")


def record_start(source, ordinal):
    header, record = unpack_from("<HH", source, 8)
    return header + (ordinal - 1) * record


def set_ascii(source, ordinal, field_offset, payload):
    start = record_start(source, ordinal) + field_offset
    source[start:start + len(payload)] = payload


def wrong_memo(profile, source_rows):
    with TemporaryDirectory(prefix="birch-writer-", dir=NEGATIVE.parent) as work:
        other = [
            row | {
                "borrowerRef": f"B-{int(row['ordinal']):04d}",
                "note": "Birch Lane copy".ljust(len(row["note"]), ".") if row["note"] else "",
            }
            for row in source_rows
        ]
        table = build_table(Path(work), profile, "LOANS", other)
        return table.with_suffix(".FPT" if profile == "profile-b" else ".DBT").read_bytes()


def create_negative(golden, output, profile, case, source_rows):
    visual = profile == "profile-b"
    role = "TOOLS" if case == "N6" else "LOANS"
    source_path = golden / profile / f"{role}.DBF"
    memo_suffix = ".FPT" if visual else ".DBT"
    source = bytearray(source_path.read_bytes())
    memo = bytearray(source_path.with_suffix(memo_suffix).read_bytes())
    memo_offset = 53 if visual else 41
    if case == "N1":
        del source[record_start(source, 20) + 10:]
    elif case in ("N2a", "N2b"):
        pack_into("<I", source, 4, 26 if case == "N2a" else 22)
        nominal_end = record_start(source, 25)
        source[nominal_end:] = b"\x1a"
    elif case == "N2c":
        record_length = unpack_from("<H", source, 10)[0]
        pack_into("<H", source, 10, record_length + 1)
    elif case == "N3":
        memo = None
    elif case == "N4a":
        if visual:
            limit = unpack_from(">I", memo)[0]
            pack_into("<I", source, record_start(source, 20) + memo_offset, limit + 1)
        else:
            limit = unpack_from("<I", memo)[0]
            set_ascii(source, 20, memo_offset, f"{limit + 1:>10}".encode("ascii"))
    elif case == "N4b":
        memo = wrong_memo(profile, source_rows)
    elif case == "N4c":
        pointer = record_start(source, 7) + memo_offset
        if visual:
            block_size = unpack_from(">H", memo, 6)[0]
            block = unpack_from("<I", source, pointer)[0]
            pack_into(">I", memo, block * block_size, 7)
        else:
            next_block = unpack_from("<I", memo)[0]
            tail_start = next_block * 512
            if len(memo) > tail_start:
                raise ValueError("Unexpected DBT allocation beyond next-free block")
            memo.extend(bytes(tail_start - len(memo)))
            memo.extend(b"N" * 512)
            pack_into("<I", memo, 0, next_block + 1)
            set_ascii(source, 7, memo_offset, f"{next_block:>10}".encode("ascii"))
    elif case == "N5":
        source[record_start(source, 10)] = 0x2A
    elif case == "N6":
        source[29] = 0
    elif case == "N7":
        if visual:
            set_ascii(source, 22, 29, b"        ")
            set_ascii(source, 23, 29, b"2026AB10")
            # Keep R24's original date payload under a set null bit to prove flag precedence.
            source[record_start(source, 24) + 57] |= 1
        else:
            set_ascii(source, 22, 29, b"20260230")
            set_ascii(source, 23, 29, b"00000000")
    elif case == "N8a":
        source[32 + 3 * 32 + 11] = ord("Y" if visual else "T")
        if visual:
            source[32 + 7 * 32 + 11] = ord("B")
    elif case == "N8b":
        source[0] = 0x32 if visual else 0x8B
    else:
        raise ValueError(f"Unknown negative fixture: {case}")

    target = output / case / profile / source_path.name
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(source)
    if memo is not None:
        target.with_suffix(memo_suffix).write_bytes(memo)
    elif target.with_suffix(memo_suffix).exists():
        target.with_suffix(memo_suffix).unlink()


def build_negatives(golden, output):
    loans = read_rows(LEDGER / "loans.csv")
    for profile in PROFILES:
        for case in CASES:
            create_negative(golden, output, profile, case, loans)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--golden", type=Path, default=GOLDEN)
    parser.add_argument("--output", type=Path, default=NEGATIVE)
    args = parser.parse_args()
    build_negatives(args.golden, args.output)
