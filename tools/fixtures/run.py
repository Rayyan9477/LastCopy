"""Build, verify or reproduce the LC-01 fixture corpus."""
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import subprocess
import sys

from build_golden import build_golden
from build_report import REPORT_NAME, build_report
from build_variants import build_variants
from check_answer_key import manifest
from corpus import FIXTURES, LEDGER, read_rows
from mutate_negatives import build_negatives

GENERATED_SUFFIXES = {".DBF", ".DBT", ".FPT", ".PDF"}


def build(output):
    golden = output / "golden" / "cedar-street"
    build_golden(golden)
    build_report(
        golden / "report" / REPORT_NAME, read_rows(LEDGER / "loans.csv"), read_rows(LEDGER / "catalogue.csv"),
        read_rows(LEDGER / "report-lines.csv"),
    )
    build_variants(golden, output / "variants")
    build_negatives(golden, output / "negative")


def generated_manifest(root):
    return manifest((p for p in root.rglob("*") if p.is_file() and p.suffix.upper() in GENERATED_SUFFIXES), root)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("build","verify","reproduce"))
    args = parser.parse_args()
    path = FIXTURES / "MANIFEST.sha256"
    if args.action == "build":
        build(FIXTURES)
        path.write_text(generated_manifest(FIXTURES), encoding="ascii", newline="\n")
        print("Built the golden, variant and negative inputs.")
        return

    expected = path.read_text(encoding="ascii")
    if args.action == "reproduce":
        with TemporaryDirectory(prefix="lc01-rebuild-", dir=FIXTURES.parent) as scratch:
            clean = Path(scratch)
            build(clean)
            if generated_manifest(clean) != expected:
                raise SystemExit("Clean rebuild differs from the recorded fixture manifest.")
        print(f"Clean rebuild reproduced all {len(expected.splitlines())} binary inputs.")
    else:
        if generated_manifest(FIXTURES) != expected:
            raise SystemExit("Fixture bytes differ from the recorded manifest.")
        for script in ("check_answer_key.py","check_ledger.py","verify_oracle.py","verify_structure.py"):
            subprocess.run([sys.executable, str(Path(__file__).with_name(script))], check=True)


if __name__ == "__main__":
    main()
