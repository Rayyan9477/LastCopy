"""Generate the variants that have changed input bytes."""
from pathlib import Path
from struct import unpack_from
import argparse

from build_golden import build_table
from build_report import REPORT_NAME, build_report
from corpus import GOLDEN, LEDGER, PROFILES, VARIANTS, field_date, read_json, read_rows


def build_variants(golden, output):
    loans = read_rows(LEDGER / "loans.csv")
    tools = read_rows(LEDGER / "catalogue.csv")
    report = read_rows(LEDGER / "report-lines.csv")
    build_report(output / "V1" / REPORT_NAME, loans, tools, report, aggregate=True)
    branch = read_json(VARIANTS / "V4/ledger/input-changes.json")["report"]["branch"]
    build_report(output / "V4" / REPORT_NAME, loans, tools, report, branch=branch)

    o2 = VARIANTS / "V2-O2/ledger"
    policy_loans = read_rows(o2 / "loans.csv")
    build_table(
        output / "V2-O2/profile-a", "profile-a", "LOANS", policy_loans,
        field_date("2026-05-31"), character_dates=True,
    )
    build_report(output / "V2-O2" / REPORT_NAME, policy_loans, tools, read_rows(o2 / "report-lines.csv"))

    v3 = read_json(VARIANTS / "V3/ledger/input-changes.json")
    updated = {row["ordinal"]: row for row in v3["replaceLoans"]}
    v3_loans = [row | updated.get(int(row["ordinal"]), {}) for row in loans] + v3["appendLoans"]
    for profile in PROFILES:
        build_table(output / "V3" / profile, profile, "LOANS", v3_loans, field_date(v3["headerDate"]))
        v5 = read_json(VARIANTS / "V5/ledger/input-changes.json")["rawDateOut"]
        source = (golden / profile / "LOANS.DBF").read_bytes()
        header_length, record_length = unpack_from("<HH", source, 8)
        date_position = header_length + (v5["ordinal"] - 1) * record_length + 21
        end = date_position + v5["width"]
        before, after = (v5[key].encode("ascii") for key in ("beforeAscii", "afterAscii"))
        if source[date_position:end] != before or len(after) != v5["width"]:
            raise ValueError(f"Wrong V5 base bytes for {profile}")
        target = output / "V5" / profile / "LOANS.DBF"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(source[:date_position] + after + source[end:])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--golden", type=Path, default=GOLDEN)
    parser.add_argument("--output", type=Path, default=VARIANTS)
    args = parser.parse_args()
    build_variants(args.golden, args.output)
