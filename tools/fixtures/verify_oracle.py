"""Compare the golden and readable variant inputs with the independent ledger."""
from datetime import datetime
from struct import unpack_from

from dbfread import DBF

from corpus import GOLDEN, LEDGER, PROFILES, VARIANTS, deleted, field_date, read_json, read_rows


def verify_table(path, source_rows, profile, *, character_dates=False):
    visual = profile == "profile-b"
    raw = path.read_bytes()
    count, header_length, record_length = unpack_from("<IHH", raw, 4)
    assert count == len(source_rows), path
    assert raw[29] == (0x03 if visual else 0), path
    reader = DBF(str(path), encoding=None if visual else "cp850")
    for expected_deleted, actual_rows in ((False, reader), (True, reader.deleted)):
        expected_rows = (row for row in source_rows if deleted(row) == expected_deleted)
        for actual, row in zip(actual_rows, expected_rows, strict=True):
            ordinal = int(row["ordinal"])
            start = header_length + (ordinal - 1) * record_length
            raw_row = raw[start:start + record_length]
            assert raw_row[0] == (0x2A if expected_deleted else 0x20), (path, ordinal)
            assert (actual["TOOLNO"], actual["BRANCH"]) == (row["itemCode"], row["branch"]), (path, ordinal)
            if path.stem == "TOOLS":
                checks = {
                    "DESCR": row["description"], "CATEGORY": row["category"], "CONDITION": row["condition"],
                }
                if visual:
                    checks["ADDED"] = datetime(2019, 6, 1)
            else:
                issued = field_date(row["issueDate"])
                returned = field_date(row["returnDate"])
                checks = {
                    "LOANNO": row["loanId"], "MEMBER": row["borrowerRef"], "NOTES": row["note"],
                    "DATEOUT": row["storedIssueDate"] if character_dates else issued,
                    "DATEIN": row["storedReturnDate"] if character_dates else returned,
                }
                if visual:
                    checks |= {"LOANDAYS": 14, "CREATED": datetime(issued.year, issued.month, issued.day, 10)}
                    assert raw_row[57] & 1 == (row["profileBReturnState"] == "null"), (path, ordinal)
                elif not character_dates and not returned:
                    assert raw_row[29:37] == b" " * 8, (path, ordinal)
            for field, expected in checks.items():
                observed = actual[field]
                if field in ("CONDITION", "NOTES"):
                    observed = observed or ""
                assert observed == expected, (path, ordinal, field, observed, expected)


def main():
    catalogue, loans = (read_rows(LEDGER / f"{name}.csv") for name in ("catalogue", "loans"))
    v3 = read_json(VARIANTS / "V3/ledger/input-changes.json")
    updated = {row["ordinal"]: row for row in v3["replaceLoans"]}
    v3_rows = [row | updated.get(int(row["ordinal"]), {}) for row in loans] + v3["appendLoans"]
    for profile in PROFILES:
        verify_table(GOLDEN / profile / "TOOLS.DBF", catalogue, profile)
        verify_table(GOLDEN / profile / "LOANS.DBF", loans, profile)
        verify_table(VARIANTS / "V3" / profile / "LOANS.DBF", v3_rows, profile)
    verify_table(
        VARIANTS / "V2-O2/profile-a/LOANS.DBF",
        read_rows(VARIANTS / "V2-O2/ledger/loans.csv"), "profile-a", character_dates=True,
    )
    print("Oracle passed 7 DBF inputs, including every active and deleted record and the raw null flag.")


if __name__ == "__main__":
    main()
