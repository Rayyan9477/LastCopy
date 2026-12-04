# Last Copy workflows

## Custodian journey

1. **Start.** Open the Cedar Street demo or create a case. Choose the catalogue, the loan table, their memo files, and the report PDF or image. Each file shows its detected profile, version byte, record counts, memo pairing state and anything unsupported. A memo pairing can be confirmed after spot-checking a few notes against their rows. The selected inputs must fit the shared 250 MiB case limit, including the report.
2. **Map.** Confirm the item, loan, issue-date, return-date and borrower-reference fields; the code page for each source with high-bit text (or "leave undecoded"); the date policy for any character-typed date; the blank, null and zero-date conventions; the report scope; the control date; and the cutover date. The catalogue branch column is optional. A catalogue row without a branch remains available for item matching and needs its own recorded disposition. Loans still need a confirmed branch. The preview shows one real row per value class and the evidence for each choice. Comparison stays disabled until every choice is confirmed.
3. **Transcribe the control.** Confirm each report line, or the total, against its page region. When a PDF page has rotation metadata, the proposed lines stay in reading order and highlight their regions on the rotated page. If positions cannot be recovered, select the region and key the line. When replacing a report, confirm its scope and lines again. A decision can carry if the cited line is still unique and its confirmed values and other dependencies agree.
4. **Compare.** Read the summary strip (control, accepted, held, possible range, label), the issue list, the selected record with its source bytes, and the matching report line side by side.
5. **Decide.** For each issue, preview the effect, then accept, exclude or hold with cited evidence. An exclusion policy applies to eligible rows without prior decisions. A row override changes a row without a source issue, and needs a rationale. Counts update after each commit.
6. **Verify physically.** Print the verification sheet, use the selected tool, borrower reference and reason to check shelves or contact borrowers, then enter the observation as shelf-check or borrower-confirmation evidence.
7. **Release.** Check the label, comparison level and state, roll-forward, counts and limits. Download the release bundle and the case file, and print the handoff.
8. **Return later.** Open the case file, reattach originals by hash and continue. A portable continuation that contains the browser’s saved revision in its history can be edited and saved to this browser when the operator enables autosave. An older or divergent file for the same case opens read-only. Open the browser copy or reimport the file with **Open as a separate case**. The separate copy keeps the file’s evidence and decisions under its own ID. A changed source, mapping, scope, date, ControlLine or evidence record stales only the decisions whose evidence changed.

## Second reviewer journey

Open a case file or a release bundle read-only. Check integrity from the bundle alone, then reattach the originals to replay it and compare businessDigest. With edit rights, the reviewer adds notes or decisions as new revisions.

## State contract

| State | What the user sees | Recovery |
|---|---|---|
| Intake pending | Required roles, detected profiles, pairing state, unsupported files | Choose the right companion, or continue with memo coverage marked missing |
| Reading | Current file, rows and bytes read | Cancel; nothing from the attempt is kept |
| Unsupported or damaged file | Header bytes, what was read, unread bytes, diagnostic codes in plain words | Choose another file, or continue with explicit coverage |
| Memo size limit | Count of memo fields left unread and an intake notice on each affected pointer | Spot-check a readable note and consult the original for any long note needed in the review |
| Mapping required | Unconfirmed fields, code pages, date policy, conventions, scope and dates, each with evidence | Confirm from source |
| Source-only | Why no comparable control exists | Attach or correct the report, or release labelled Source-only |
| Incomparable | Case scope beside report scope | Correct the scope, or release labelled Source-only |
| Review in progress | Issue counts by state; possible range | Next issue |
| Totals agree, rows held | Report total, accepted total, held count, possible range; label Reviewed with holds | Open held rows, or print the verification sheet |
| Ready to release | Label, comparison, roll-forward, counts, limits | Release |
| Stale | What changed; carried, stale and retired decisions, with old and new evidence side by side; previous releases still inspectable | Re-decide stale items |
| Read-only | Another tab holds this case | Switch tabs, or take over after closing the other |
| Older, divergent or unproven same-case revision | The file opens read-only and identifies the conflict | Open the browser copy or use **Open as a separate case** to preserve both branches |
| Storage unavailable | Autosave failed; what is still in memory | Download the case file before closing |

The domain layer decides comparability, labels and export gates, and the UI only displays them. Every action has a keyboard path ([DESIGN.md](DESIGN.md)). The judge demo needs no account.
