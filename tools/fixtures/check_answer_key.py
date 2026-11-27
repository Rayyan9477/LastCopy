"""Create or verify the LC-01 draft answer-key checksum inventory."""
from hashlib import sha256
from pathlib import Path
import argparse

from corpus import FIXTURES


def answer_files(path):
    for file in path.rglob("*"):
        relative = file.relative_to(path)
        if file.is_file() and (
            "ledger" in relative.parts or file.name.startswith("expected")
            or file.name == "decisions.json"
        ):
            yield file


def manifest(files, root):
    return "".join(
        f"{sha256(file.read_bytes()).hexdigest()}  {file.relative_to(root).as_posix()}\n"
        for file in sorted(files, key=lambda item: item.relative_to(root).as_posix())
    )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write-draft", action="store_true")
    args = parser.parse_args()
    expected = manifest(answer_files(FIXTURES), FIXTURES)
    path = FIXTURES / "ANSWER-KEY.sha256"
    if args.write_draft:
        path.write_text(expected, encoding="ascii", newline="\n")
    if path.read_text(encoding="ascii") != expected:
        raise SystemExit("Answer-key inventory differs from the recorded checksum.")
    print(f"Answer key: {len(expected.splitlines())} files, inventory sha256 {sha256(path.read_bytes()).hexdigest()}")


if __name__ == "__main__":
    main()
