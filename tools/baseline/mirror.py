"""Write a same-shape, relabelled Cedar Street comparison input outside the frozen corpus."""

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "fixtures"))

from build_golden import build_table
from build_report import REPORT_NAME, build_report
from corpus import LEDGER, read_rows


def mirrored(rows):
    for record in rows:
        row = dict(record)
        for field, source, target in (("loanId", "L-10", "L-20"), ("itemCode", "T", "Q"), ("borrowerRef", "M-", "N-")):
            if field in row and row[field].startswith(source):
                row[field] = target + row[field][len(source):]
        yield row


def main():
    output = ROOT / "test-results" / "lc-07" / "mirror"
    catalogue = list(mirrored(read_rows(LEDGER / "catalogue.csv")))
    loans = list(mirrored(read_rows(LEDGER / "loans.csv")))
    lines = list(mirrored(read_rows(LEDGER / "report-lines.csv")))
    for profile in ("profile-a", "profile-b"):
        build_table(output / profile, profile, "TOOLS", catalogue)
        build_table(output / profile, profile, "LOANS", loans)
    build_report(output / "report" / REPORT_NAME, loans, catalogue, lines)
    print(f"Built mirrored input with {len(catalogue)} catalogue rows, {len(loans)} loan rows and {len(lines)} printed loans.")


if __name__ == "__main__":
    main()
