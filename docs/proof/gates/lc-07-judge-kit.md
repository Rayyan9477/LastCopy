# Judge kit and clean-build check

Measured December 2, 2026, on build `ff8529180904ef1949966edae6882338a13a84a19dbe70b04a45ee8cefbcda68`. Cedar Street uses synthetic tool-library records.

## Judge path

1. Open the reviewed example with `?demo=reviewed`. The printed report and recovered register agree on all 18 lines. L-1020 still needs a shelf check for T-099.
2. Inspect L-1020 and open **Print verification sheet**. The sheet carries the action to the shelf.
3. Verify the provided release ZIP, replay with the exact originals and compare the downloaded receipt with the kit's recorded JSON. In **Proof**, V2-O4 shows how one omitted loan and one extra deleted row can leave the total at 18.

The [93-second captioned demo](../../demo/last-copy-local.webm) covers the fresh workflow from 16 to 18 accepted, the replay download and the equal-total example.

## Local packages

Both archives were extracted and verified after packaging. They are under the ignored local output directory `test-results/lc-07/judge-round/packages-abd6fa1b/`.

| File | Contents | SHA-256 |
|---|---|---|
| `Last-Copy-static-site.zip` | The 11 built assets and eight license files. Extract and serve from an HTTP origin with `index.html` at the root. | `786816f48c121dcd570948cf5c155a3f4d21f1d0af47a701ce19c20a002b14a9` |
| `Last-Copy-Cedar-Street-evidence.zip` | The measured DBT saved case and release ZIP, actual replay receipt, the five exact originals, measured proof and instructions. | `e5e0936b2870302438608011eae0cdb9c1728a1ef3d7ea362677ea046c196685` |

With project dependencies installed, run the checker from the repository root against the extracted evidence directory.

```powershell
node tools/proof/check-judge-evidence.mjs <extracted-evidence-directory>
```

The checker independently hashes the manifest, its eight outputs, the original files, the saved case and the recorded receipt. It checks the exported business digest, full physical row coverage (24 loans and 32 catalogue rows), and the exact held row and action. The browser replay recomputes the review from the original files. [Checker](../../../tools/proof/check-judge-evidence.mjs) · [Separate Visual FoxPro and NVDA evidence](lc-07-replay-receipt.md)

## Results

- Before the Git attributes change, the Windows clean filter changed the raw bytes of `package.json`, an input to the build fingerprint. The new attributes preserve the bytes of all 98 fingerprint inputs in the true, input and false `core.autocrlf` checks.
- A clean directory with copied source inputs and a fresh `npm ci` produced 11 assets byte-identical to the measured build. The first cache-only install missed a package, and the normal install succeeded.
- Windows Chromium 159.0.8154.6 served from a fresh loopback static origin opened the reviewed deep link, restored the packaged case with the five attached files, opened the shelf-check sheet, verified the packaged release by expected ID, and downloaded byte-identical receipt JSON. Proof showed the same build and the V2-O4 omitted and extra row.
- WSL Firefox 159.0 on a second static origin opened and replayed the reviewed example, passed the 390 px check and loaded the fresh example at 16 accepted. Both recorded browser journeys made zero post-load requests.
- The checker rejected seven modified copies, including a swapped hold and a duplicate physical row with updated digest links. Typecheck and 101 tests passed. The 69-file approved fixture inventory matched.

Kiro CLI wrote the requirements, design and initial checker. Codex tightened the physical-row and case checks and ran the clean-build, archive and browser verification. AGY CLI reviewed the plan and checker. The independent viewer trial and publication remain pending. [Kiro spec](../../../.kiro/specs/judge-evidence/tasks.md) · [Build log](../build-log.md)
