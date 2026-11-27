"""Serialize original Cedar Street fixture ledgers with an independent writer."""
from datetime import datetime
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse

import dbf

from corpus import CONTROL_DATE, GOLDEN, LEDGER, PROFILES, deleted, field_date, read_rows

SCHEMAS = {
    "profile-a": {
        "TOOLS": "TOOLNO C(6); DESCR C(30); CATEGORY C(12); BRANCH C(4); CONDITION M",
        "LOANS": "LOANNO C(8); TOOLNO C(6); MEMBER C(6); DATEOUT D; DATEIN D; BRANCH C(4); NOTES M",
    },
    "profile-b": {
        "TOOLS": "TOOLNO C(6); DESCR C(30); CATEGORY C(12); BRANCH C(4); CONDITION M; ADDED T",
        "LOANS": "LOANNO C(8); TOOLNO C(6); MEMBER C(6); DATEOUT D; DATEIN D NULL; LOANDAYS I; BRANCH C(4); CREATED T; NOTES M",
    },
}


def row_values(role, row, visual, character_dates):
    if role == "TOOLS":
        item = (row["itemCode"], row["description"], row["category"], row["branch"], row["condition"] or None)
        return item + (datetime(2019, 6, 1),) if visual else item

    issued = field_date(row["issueDate"])
    returned = field_date(row["returnDate"])
    if character_dates:
        issued, returned = row["storedIssueDate"], row["storedReturnDate"]
    loan = (row["loanId"], row["itemCode"], row["borrowerRef"], issued)
    if visual:
        created = datetime(issued.year, issued.month, issued.day, 10)
        return loan + (returned or dbf.Null, 14, row["branch"], created, row["note"] or None)
    return loan + (returned, row["branch"], row["note"] or None)


def build_table(directory, profile, role, rows, header_date=CONTROL_DATE, character_dates=False):
    directory.mkdir(parents=True, exist_ok=True)
    visual = profile == "profile-b"
    if character_dates and (visual or role != "LOANS"):
        raise ValueError("Character-date fixture uses only the Profile A loans schema")
    schema = SCHEMAS[profile][role]
    if character_dates:
        schema = schema.replace("DATEOUT D; DATEIN D", "DATEOUT C(8); DATEIN C(8)")
    with TemporaryDirectory(prefix="writer-", dir=directory) as staging:
        table_path = Path(staging) / f"{role}.dbf"
        table = dbf.Table(
            str(table_path), schema, dbf_type="vfp" if visual else "db3",
            codepage="cp1252" if visual else "cp850",
        )
        table.open(dbf.READ_WRITE)
        try:
            for row in rows:
                values = dict(zip(table.field_names, row_values(role, row, visual, character_dates), strict=True))
                memo_field = "CONDITION" if role == "TOOLS" else "NOTES"
                if values[memo_field] is None:
                    del values[memo_field]
                table.append(values)
                if deleted(row):
                    dbf.delete(table[-1])
        finally:
            table.close()
        raw = bytearray(table_path.read_bytes())
        memo_suffix = ".fpt" if visual else ".dbt"
        memo = table_path.with_suffix(memo_suffix).read_bytes()

    raw[1:4] = bytes((header_date.year - 1900, header_date.month, header_date.day))
    if visual:
        # The writer leaves the VFP table flag unset even with an FPT present.
        raw[28] |= 0x02
    else:
        raw[29] = 0
    destination = directory / f"{role}.DBF"
    destination.write_bytes(raw)
    destination.with_suffix(memo_suffix.upper()).write_bytes(memo)
    return destination


def build_golden(output):
    tables = {"TOOLS": read_rows(LEDGER / "catalogue.csv"), "LOANS": read_rows(LEDGER / "loans.csv")}
    for profile in PROFILES:
        for role, rows in tables.items():
            build_table(output / profile, profile, role, rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=GOLDEN)
    build_golden(parser.parse_args().output)
