"""Shared paths and input handling for the fixture tools."""
from datetime import date
from pathlib import Path
import csv
import json

PROJECT = Path(__file__).resolve().parents[2]
FIXTURES = PROJECT / "fixtures"
GOLDEN = FIXTURES / "golden" / "cedar-street"
LEDGER = GOLDEN / "ledger"
VARIANTS = FIXTURES / "variants"
NEGATIVE = FIXTURES / "negative"
CONTROL_DATE = date(2026, 4, 18)
PROFILES = ("profile-a", "profile-b")


def read_rows(path):
    with path.open(encoding="utf-8", newline="") as stream:
        return list(csv.DictReader(stream))


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def field_date(text):
    return date.fromisoformat(text) if text else None


def deleted(row):
    return row["deleted"] in ("true", True)
