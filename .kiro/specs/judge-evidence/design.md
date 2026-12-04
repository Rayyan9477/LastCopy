# Judge evidence verification: design

One ES module, `tools/proof/check-judge-evidence.mjs`, about 150 lines.

- `same(label, actual, expected)` compares with `assert.deepStrictEqual` and throws a message naming the label. `main` catches, prints `FAIL: <message>` and sets exit code 1.
- Input: read the fixed file names under the directory. `unzipSync` (fflate) reads `release.zip` into memory. JSON is parsed from bytes. All hashes are SHA-256 hex from `node:crypto`.
- Flow: measured and browser records, then zip inventory and manifest, then outputs against descriptors, then case binding, receipt, originals, then ledger from `loans.jsonl` and `exceptions.jsonl`.
- The receipt is rebuilt from the manifest and `basis.json` (same shape the browser test asserts, `tests/e2e/release.mjs`) and compared with the supplied receipt.
- Role to file name is a constant table. `basis.json` original names are display-only and not used.
- Exact catalogue and loan physical keys prevent duplicate or omitted rows. The held loan must be `loans:20` / `L-1020`, and its held row exception carries the next action.
- Recompute the saved case and exported business digests using the canonical JSON rules, and compare the case basis and journal to the release files.

The browser performs DBF parsing, report interpretation and release-label derivation when replaying the original files.
