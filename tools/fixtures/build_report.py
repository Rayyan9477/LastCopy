"""Generate the fictional legacy control report from the source ledgers."""
from datetime import date
from pathlib import Path
import argparse
import re

from reportlab.lib.pagesizes import letter
from reportlab.pdfgen.canvas import Canvas

from corpus import CONTROL_DATE, GOLDEN, LEDGER, deleted, field_date, read_rows

REPORT_NAME = "cedar-street-loans-2026-04-18.pdf"
COLUMNS = (42, 112, 175, 392, 475)


def normalized_item(code):
    clean = re.sub(r"[- ]", "", code.upper())
    return re.sub(r"(?<=\D)0+(?=\d)", "", clean)


def legacy_report(loans, catalogue, control_date):
    live_items = {normalized_item(row["itemCode"]): row for row in catalogue if not deleted(row)}
    seen_ids = set()
    lines = []
    for row in loans:
        loan_id = row["loanId"]
        if loan_id in seen_ids:
            continue
        seen_ids.add(loan_id)
        returned = field_date(row["returnDate"])
        item = live_items.get(normalized_item(row["itemCode"]))
        if (
            row["branch"] != "MAIN"
            or deleted(row)
            or item is None
            or field_date(row["issueDate"]) > control_date
            or (returned and returned <= control_date)
        ):
            continue
        lines.append({
            "line": str(len(lines) + 1), "loanId": loan_id, "itemCode": item["itemCode"],
            "description": item["description"], "borrowerRef": row["borrowerRef"],
            "issueDate": row["issueDate"],
        })
    return lines


def build_report(output, loans, catalogue, expected_lines, *, branch="MAIN", aggregate=False):
    lines = legacy_report(loans, catalogue, CONTROL_DATE)
    if lines != expected_lines:
        raise ValueError("The legacy report model disagrees with the planned printed lines")
    output.parent.mkdir(parents=True, exist_ok=True)
    pdf = Canvas(str(output), pagesize=letter, invariant=1)
    pdf.setTitle("Cedar Street Tool Library outstanding loans")
    pdf.setFont("Helvetica-Bold", 16)
    pdf.drawString(42, 737, "Cedar Street Tool Library")
    pdf.setFont("Helvetica", 11)
    pdf.drawString(42, 714, f"Loans outstanding · Branch {branch} · as at {CONTROL_DATE:%d/%m/%Y}")
    y = 678
    if not aggregate:
        pdf.setFont("Helvetica-Bold", 10)
        for x, text in zip(COLUMNS, ("Loan", "Tool", "Description", "Member", "Out"), strict=True):
            pdf.drawString(x, y, text)
        pdf.line(42, y - 6, 556, y - 6)
        pdf.setFont("Helvetica", 10)
        for line in lines:
            y -= 22
            issued = date.fromisoformat(line["issueDate"])
            cells = (line["loanId"], line["itemCode"], line["description"], line["borrowerRef"], f"{issued:%d/%m/%Y}")
            for x, text in zip(COLUMNS, cells, strict=True):
                pdf.drawString(x, y, text)
    pdf.setFont("Helvetica-Bold", 11)
    pdf.drawString(42, y - 42, f"Loans outstanding: {len(lines)}")
    pdf.showPage()
    pdf.save()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=GOLDEN / "report" / REPORT_NAME)
    build_report(
        parser.parse_args().output,
        read_rows(LEDGER / "loans.csv"), read_rows(LEDGER / "catalogue.csv"),
        read_rows(LEDGER / "report-lines.csv"),
    )
