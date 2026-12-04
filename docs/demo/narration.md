# Last Copy demo narration

Target length 2:40. Record the narration over the finished widescreen capture. Keep the text adaptable to the visible action and leave enough room for the shelf-check and replay result to be read.

| Time | On screen | Read aloud |
|---|---|---|
| 0:00–0:20 | Cedar Street reviewed example and the printed report | A tool library retires its lending system. Its volunteer custodian gets two DBF tables, some memo files and one printed loans report. Before the new system opens, somebody has to decide which loans carry over and which tools still need finding. |
| 0:20–0:43 | Archive intake, decoded fields and row locator | Last Copy reads dBASE and Visual FoxPro files in the browser and keeps a byte locator for each record. In our synthetic comparison, Excel’s direct import showed 23 of 24 physical loan rows. Last Copy accounted for all 24, including the deletion-marked row. |
| 0:43–1:18 | Alias and duplicate decision, 16 then 18 accepted | Cedar Street starts with sixteen accepted loans. The printed line identifies the correct item alias. The issue date and item distinguish two physical rows with the same loan ID. Each decision leaves the evidence visible. Now all eighteen printed loan lines match. |
| 1:18–1:43 | L-1020, deletion-flagged catalogue record and sheet | One loan is still held. The printed report omits L-1020, and the record for its tool, T-099, is marked deleted. The custodian takes a shelf-check sheet to the tools. Until that evidence comes back, the release keeps the loan held. |
| 1:43–2:05 | Release replay, receipt, Proof V2-O4 | A second custodian can replay the review with the exact originals and download a receipt with the same hold. In this separate test, swapping a valid loan for a deleted row leaves the total at eighteen. Comparing the physical rows catches both changes. |
| 2:05–2:32 | Kiro spec files, actual hook output and passing tests | Kiro CLI wrote the replay-receipt and hardening specs and worked from project steering. We ran the fixture guard and tested how replay and row matching handle changed inputs. Codex checked the browser build and AGY reviewed the results. The answer key was frozen before parser work. |
| 2:32–2:40 | Close on Print verification sheet | Here’s what moves to the new register, and here’s the next shelf check. |

Capture the Kiro scene from the actual spec and the observed CLI output. Read the claims against the final [Kiro record](../proof/kiro.md) before recording. Use the [verified widescreen capture](last-copy-widescreen.webm) for the live app sequence. The current file runs 1:53. Extend the relevant shots and add the Kiro footage to fit the narration.
