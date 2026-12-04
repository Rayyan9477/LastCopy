# Last Copy judge review

Updated 2026-12-05. Target category **Resurrection**. Kiroween first screens for theme fit and reasonable use of the required tools. Entries that pass are scored equally across five criteria. [Official rules](https://kiroween.devpost.com/rules)

| Criterion | Evidence to lead with | Remaining work |
|---|---|---|
| Potential impact | A volunteer custodian can decide which loans transfer and take a printed shelf-check sheet to the tools. The synthetic builder baseline accounted for all 24 physical loans and the Excel 16.0 DBF route exposed 23. Both routes identified the held orphan. | Independent viewer trial deferred. The current impact evidence is synthetic and includes builder bias. |
| Technological implementation | The verified release binds original bytes, operator decisions and the recomputed digest. Kiro CLI authored and implemented the replay receipt and initial independent evidence checker. Both memo profiles produced byte-identical receipts per profile in Windows Chromium and WSL Firefox. | Include the specs, implementation and independent results in the final submission. |
| Design | The reviewed link opens the decision immediately and preserves the fresh workflow. The app passed keyboard, 200% reflow and 390px checks. NVDA passed all 14 speech checkpoints on build `8b7b4305`, including the shelf-check table and native receipt download. [Accessibility record](proof/accessibility.md) | Independent viewer timing deferred. |
| Innovation | The wrong membership fixture keeps the printed total at 18 while one accepted loan disappears and one deleted row is added. Row-level comparison exposes both. Cedar Street's matched control and still-held orphan explain the responsibility that survives conversion. | Lead the walkthrough with these concrete results. |
| Presentation | The local 2:25 demo of frozen build `8b7b4305` shows the operator workflow and Kiro evidence with synthetic narration and English captions. | Review the preview and verify the eventual app, GitHub and public YouTube links from a clean session. |

## Verified defects and fixes

| Priority | Reproduced before change | Fix and observed check |
|---|---|---|
| High | After L-1020 changed to tool T-097, the matched summary showed “Shelf check T-099” from a stale decision. | The current summary requests fresh evidence review. The old instruction is labelled as previous in the record history. A synthetic in-memory edit reproduced the failure and passed in both tested browsers after the fix. |
| High | A previously resolved duplicate group gained a third physical row under L-1018. The draft still selected the former acceptance. The new row had no recorded outcome in the previous decision. | A stale issue starts a fresh draft. Every current row begins held, while the previous decision stays visible. The test commits a deliberate hold with a new rationale and action for the three-row group. |
| Medium | The verification sheet action was unavailable before totals agreed or in source-only review. | The action is available during both unsettled and source-only reconciliation. The browser checks open a sheet containing L-1020 before resolution. The unresolved check also closes the dialog and checks focus restoration. |
| Medium | A reviewed-demo link fell back silently to the blank archive workspace when its snapshot belonged to another build. | The link now reports that its reviewed snapshot is unavailable and offers a fresh Cedar Street review. Tested on a production build with a stale embedded-evidence candidate. |
| Medium | The Git clean filter could rewrite a fingerprint input and change the build ID on a fresh checkout. | The exact-byte attributes cover the 104 inputs to the current build fingerprint and the embedded reviewed case. A clean dependency install and rebuild from the local checkpoint reproduced all 11 measured assets. |

## Judge path

1. Open the measured app at `?demo=reviewed`. Point to 18 printed matches, L-1020 held, and shelf check T-099.
2. Inspect L-1020 and its deleted catalogue evidence. Open the verification sheet while the decision is in view.
3. Open **Verify release**, load the bundled Cedar Street release and use the bundled originals to reproduce the receipt. Use **Start a fresh Cedar Street review** to see the full decision workflow from 16 to 18 accepted.
4. Open Proof and use V2-O4 to show why a matching total could not detect a swapped physical row.

[Current build evidence](proof/gates/lc-07-dec5-pdf-sample.md) · [Kiro evidence](proof/kiro.md) · [Publication approvals](launch-checklist.md)
