# Last Copy workflows

## Custodian journey

1. **Start.** Open the Cedar Street demo or create a case. Choose the catalogue, the loan table, their memo files, and the report PDF or image. Each file shows its detected profile, version byte, record counts, memo pairing state and anything unsupported. A memo pairing can be confirmed after spot-checking a few notes against their rows.
2. **Map.** Confirm the item, loan, issue-date, return-date and borrower-reference fields; the code page for each source with high-bit text (or "leave undecoded"); the date policy for any character-typed date; the blank, null and zero-date conventions; the report scope; the control date; and the cutover date. The preview shows one real row per value class and the evidence for each choice. Comparison stays disabled until every choice is confirmed.
3. **Transcribe the control.** Confirm each report line, or the total, against its page region. Text-layer and OCR proposals need confirmation.
4. **Compare.** Read the summary strip (control, accepted, held, possible range, label), the issue list, the selected record with its source bytes, and the matching report line side by side.
5. **Decide.** For each issue, preview the effect, then accept, exclude or hold with cited evidence. A policy applies one recorded rule to many issues. A row override changes a row that has no issue, and needs a rationale. Counts update after each commit.
6. **Verify physically.** Print the verification sheet, check shelves or contact borrowers, and enter each result as shelf-check or borrower-confirmation evidence.
7. **Release.** Check the label, comparison level and state, roll-forward, counts and limits. Download the release bundle and the case file, and print the handoff.
8. **Return later.** Open the case file, reattach originals by hash and continue. A changed source, mapping, scope, date, ControlLine or evidence record stales only the decisions whose evidence changed.

## Second reviewer journey

Open a case file or a release bundle read-only. Check integrity from the bundle alone, then reattach the originals to replay it and compare businessDigest. With edit rights, the reviewer adds notes or decisions as new revisions.

## State contract

| State | What the user sees | Recovery |
|---|---|---|
| Intake pending | Required roles, detected profiles, pairing state, unsupported files | Choose the right companion, or continue with memo coverage marked missing |
| Reading | Current file, rows and bytes read | Cancel; nothing from the attempt is kept |
| Unsupported or damaged file | Header bytes, what was read, unread bytes, diagnostic codes in plain words | Choose another file, or continue with explicit coverage |
| Mapping required | Unconfirmed fields, code pages, date policy, conventions, scope and dates, each with evidence | Confirm from source |
| Source-only | Why no comparable control exists | Attach or correct the report, or release labelled Source-only |
| Incomparable | Case scope beside report scope | Correct the scope, or release labelled Source-only |
| Review in progress | Issue counts by state; possible range | Next issue |
| Totals agree, rows held | Report total, accepted total, held count, possible range; label Reviewed with holds | Open held rows, or print the verification sheet |
| Ready to release | Label, comparison, roll-forward, counts, limits | Release |
| Stale | What changed; carried, stale and retired decisions, with old and new evidence side by side; previous releases still inspectable | Re-decide stale items |
| Read-only | Another tab holds this case | Switch tabs, or take over after closing the other |
| Storage unavailable | Autosave failed; what is still in memory | Download the case file before closing |

The domain layer decides comparability, labels and export gates, and the UI only displays them. Every action has a keyboard path ([DESIGN.md](DESIGN.md)). The judge demo needs no account.
