"""Check the known-answer ledgers without running Last Copy."""
from collections import Counter
from datetime import date, datetime

from corpus import LEDGER, VARIANTS, read_json, read_rows


def opened(rows, accepted_ordinals, policy, as_of):
    active = set()
    for row in rows:
        issued = datetime.strptime(row["storedIssueDate"], policy).date()
        returned = row["storedReturnDate"]
        if int(row["ordinal"]) in accepted_ordinals and issued <= as_of and (
            not returned or datetime.strptime(returned, policy).date() > as_of
        ):
            active.add(row["loanId"])
    return sorted(active)


def main():
    loans, catalogue, report = [read_rows(LEDGER / f"{name}.csv") for name in ("loans","catalogue","report-lines")]
    outcome = read_json(LEDGER / "expected.json")
    assert len(loans) == 24 and len(catalogue) == 32 and len(report) == 18
    assert [int(row["ordinal"]) for row in loans] == list(range(1,25))
    assert Counter(row["loanId"] for row in loans).most_common(1) == [("L-1018",2)]
    assert [row["ordinal"] for row in loans if row["deleted"] == "true"] == ["21"]
    assert [row["itemCode"] for row in catalogue if row["deleted"] == "true"] == ["T-098","T-099"]
    for name, counts, possible, catalogue_counts in (
        ("before",(16,3,0,5),[16,20],(30,0,2)), ("after",(18,3,2,1),[18,19],(30,1,1)),
    ):
        stage = outcome[name]
        states = stage["loanDispositions"]
        assert set(states) == {f"R{i:02d}" for i in range(1,25)}
        actual = Counter(states.values())
        assert tuple(actual[key] for key in ("accepted-open","historical","excluded","held")) == counts
        possible_keys = {row["loanId"] for row in loans if states[f"R{int(row['ordinal']):02d}"] == "held" and not row["returnDate"]}
        assert [counts[0],counts[0]+len(possible_keys)] == possible == stage["comparison"]["possibleRange"]
        item_states = stage["catalogueDispositions"]
        assert tuple(len(item_states[key]) for key in ("accepted","excluded","held")) == catalogue_counts
        assert Counter(code for group in item_states.values() for code in group) == Counter(row["itemCode"] for row in catalogue)
    assert [row["loanId"] for row in report] == [f"L-{i}" for i in range(1001,1019)]
    assert [row["itemCode"] for row in report[-2:]] == ["T-007","T-012"]
    assert len(list(VARIANTS.glob("*/expected.json"))) == 10
    o2 = read_rows(VARIANTS / "V2-O2/ledger/loans.csv")
    expected = read_json(VARIANTS / "V2-O2/expected.json")
    candidates = set(range(1,19)) | {22,23,24}
    for key, policy in (("dayFirst","%d/%m/%y"),("monthFirst","%m/%d/%y")):
        assert opened(o2,candidates,policy,date(2026,4,18)) == expected[key]["controlOpenLoanIds"]
        assert opened(o2,candidates,policy,date(2026,5,31)) == expected[key]["cutoverOpenLoanIds"]
    print("Ledger passed both ranges, all golden dispositions, 18 report lines, ten variants and the exact date swap.")


if __name__ == "__main__":
    main()
