# LC-07 local baseline

One builder-assisted comparison on 2026-11-27. The spreadsheet arm used a Cedar Street mirror with relabelled loan, tool and member IDs. The app arm used the frozen Cedar Street fixture of the same structure. Each arm had 24 physical loans, 32 catalogue rows and the 18-line printed control. The spreadsheet arm came first. The builder knew the fixture and classified the rows exposed by the spreadsheet against the printed report. The app arm used scripted browser input. A counterbalanced participant trial and active operator minutes are unmeasured.

| Observation | Excel 16.0 direct DBF open and printed report | Last Copy |
|---|---:|---:|
| Physical loan rows visible for review | 23 of 24 | 24 of 24 |
| Physical loan rows classified correctly | 23 of 24 | 24 of 24 |
| Orphan found and held | Yes, L-2020 in the mirror | Yes, L-1020 |
| Wrongly carried loans | 0 | 0 |
| Omitted physical row | Deleted R21 | 0 |
| Catalogue rows visible | 30 of 32 | 32 of 32 |

The Excel Profile A import skipped the deletion-flagged loan R21 and catalogue records Q-098 and Q-099. Its NOTES and CONDITION columns had no visible memo text. Its Profile B open did not expose the DBF columns as a usable table. The visible orphan could still be identified by comparing its item against the visible catalogue. The workbook read took 0.976 machine seconds. Browser automation took 1.639 machine seconds to prepare, review and release. Those timings measure different operations.

The Excel observation applies to this version, these inputs and this import path. The comparison uses synthetic fixtures and one builder.

Reproduce from the repo root with the fixture Python environment and the production preview. Run tools/baseline/mirror.py, tools/baseline/inspect-excel.ps1, tests/e2e/baseline.mjs and tools/baseline/score.mjs. The scripts write their observations and score to test-results/lc-07. The source fixture inventory is unchanged.

The [participant protocol and score sheet](participant-baseline.md) are ready. The mirrored archive was also loaded through the normal file intake in Chromium. All 18 mirrored loan lines were proposed for independent confirmation, and L-2020 started held. [Local gate](gates/lc-07-local.md)
