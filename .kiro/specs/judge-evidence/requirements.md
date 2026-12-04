# Judge evidence verification: requirements

Task LC-07. A judge can check the recorded Cedar Street (dBASE III / DBT) evidence offline with one command.

## Scope

- `node tools/proof/check-judge-evidence.mjs <evidence-directory>` uses Node built-ins and the existing `fflate`. It does no network or other external I/O and imports no app source.
- It verifies the known synthetic Cedar Street sample only. It does not replay the app, rederive the reconciliation, authenticate or sign anything, or show real-world validity.

## Evidence directory (fixed names)

`release.zip`, `replay-receipt.json`, `measured.json`, `case.json`, and `originals/` holding `TOOLS.DBF`, `TOOLS.DBT`, `LOANS.DBF`, `LOANS.DBT`, `cedar-street-loans-2026-04-18.pdf`. Other files are ignored. Names from JSON are never used as paths.

## Acceptance criteria

1. The measured build is the build in the manifest, the receipt and the case. Chromium and Firefox records each show 2 replays, 0 requests, held `L-1020`, the manifest business digest and the receipt SHA-256 of the supplied receipt bytes.
2. The SHA-256 of `manifest.json` equals `receipt.releaseId`.
3. The zip holds exactly `manifest.json` plus the 8 manifest outputs. Each output matches its descriptor SHA-256 and byte length.
4. The manifest and case agree on build, basis digest and decision-set digest. The label, dates, comparison (18 of 18, matched, row-keyed) and loan ledger match the sample.
5. The receipt has exactly the schema's keys and values, with one hold `{key: loans:20, loanId: L-1020, nextAction: Shelf check T-099.}`.
6. Original roles map to fixed files. Their SHA-256 values equal `basis.json`, the case and the receipt.
7. `loans.jsonl` has 24 rows (18 accepted-open, 3 historical, 2 excluded, 1 held). L-1020 is the held row and `exceptions.jsonl` carries `Shelf check T-099.` for it.
8. Any mismatch exits nonzero with a one-line message naming it. Success prints a short summary with build, release ID and the held row.
