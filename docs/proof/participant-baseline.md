# Counterbalanced Cedar Street baseline

This optional participant trial supplements the [builder-assisted baseline](results.md). So far it has no participant observations. Use one to three volunteers who did not build Last Copy and have not seen either case. Use different people for the [ten-second viewer test](viewer-test.md) so they see the hero without knowing the case.

## Prepare both arms

- Build the mirror from the project root with `& .\.venv\Scripts\python.exe tools/baseline/mirror.py`. The original is under `fixtures/golden/cedar-street/`. The mirror is under `test-results/lc-07/mirror/`. Use Profile A (dBASE III with DBT) for this comparison. Each case supplies the two DBFs, two DBTs and its own `report/cedar-street-loans-2026-04-18.pdf`.
- Use the same workstation and PDF viewer. Start Excel at an empty workbook and grant access to the five files. Start Last Copy in a fresh browser context and choose the local archive workspace. Give the participant the five files there too. Use the same read-only originals for all trials.
- Share only the task prompt, the files for the current arm and a blank response sheet. Record an anonymous code, Excel version and app build. Offer basic tool navigation only before timing, without discussing fixture IDs, dispositions or totals.

| Participant | First arm | Second arm |
|---|---|---|
| P1 | Excel + original | Last Copy + mirror |
| P2 | Last Copy + original | Excel + mirror |
| P3, if available | Excel + mirror | Last Copy + original |

This small assignment rotates case and tool order. Record the actual assignment because two or three participants cannot fill every order and case assignment equally.

## Prompt for the participant

> You are preparing the opening loan register for branch MAIN as of 18 April 2026. Use the archive and printed control report. For each loan row you can identify, record the member reference, loan ID and item code. Decide whether to carry it as an open loan, retain it as history, exclude it or hold it for review. For a hold, note what would settle it. Save your classification as a worksheet or a Last Copy release. Report any limitations you encountered.

Start timing when the participant receives the input folder. Keep one stopwatch and pause for breaks and passive waits. Include all active reading, setup, review and export time in both arms. Observe without directing decisions. Stop once the participant saves their result or elects to stop. Keep all results and timing notes local.

## Scoring for the facilitator

The response sheet can use `Member reference | Loan ID | Item code | Disposition | Next action`. Last Copy records physical loan keys and borrower references in the typed register. Match spreadsheet responses against the frozen `ledger/loans.csv` and `ledger/expected.json` by member reference, with the corresponding N-prefixed reference for the mirror. This preserves the identity of duplicate loan IDs. Cross-check loan IDs and item codes against the correct case. Score a conflicting or duplicate response once as incorrect and record the conflict. Omitted rows are visible as omissions rather than silently excluded from the denominator.

For each arm record active minutes, visible physical loans, correctly classified loans out of 24, omitted physical rows, whether the orphan was found and held, and the number of loans wrongly carried as open. Record the reported next action and archive limitations. Count correct dispositions from the approved after-review answer key. Keep each arm's outcomes separate and retain the tool sequence. If volunteers are unavailable, retain the builder comparison with its disclosed bias.

| Participant | Tool and case | Active minutes | Visible loans | Correct / 24 | Omitted | Orphan held | Wrongly carried | Action and limitations |
|---|---|---:|---:|---:|---|---|---:|---|
| | | | | | | | | |
