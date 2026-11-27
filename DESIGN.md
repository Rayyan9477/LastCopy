# Last Copy design

## Direction

A library records workbench: the visual language of catalogue cards, file labels and pencilled checks inside a quiet modern interface. The hero screen sets a disputed loan row beside its source and its report line, so the discrepancy and the next action read in one glance.

| Token | Value | Role |
|---|---|---|
| Paper | #F4F1E8 | Work surface |
| Ink | #262B27 | Body text and numbers |
| Forest | #244A3C | Primary action, navigation, matched states |
| Ochre | #775018 | Needs review |
| Oxblood | #932F31 | Holds and conflicts |
| White | #FFFFFF | Source panes and focus separation |

Use Source Sans 3 (self-hosted, with a system fallback) for body text and IBM Plex Mono (self-hosted) for IDs, dates, counts, digests and bytes. The type scale is 13/15/18/24/32 px. Comparable numeric columns use tabular numerals. Every state pairs an icon with a word. Calculated contrast on Paper is about 6.3:1 for Ochre, 6.9:1 for Oxblood and 8.8:1 for Forest; LC-06 confirms these with tooling.

## Storyboard

- **Start:** open the Cedar Street demo or choose files. One sentence states the outcome. No marketing hero inside the workbench.
- **Case setup:** file roles stacked, each with profile, version byte, counts, pairing state and anything unsupported. The mapping pane previews one real row per value class with its exact source location. Date and code-page choices show their evidence side by side.
- **Review:** the summary strip sits on top. The issue list with filters is on the left, record inspection in the centre, and the report and source viewer on the right, with the report line for the selected row highlighted. An optional Source bytes panel shows the record's hex, with field boundaries, deletion byte and memo pointer marked.
- **Decision:** explicit options such as *Use this report line*, *Hold for shelf check* and *Exclude from live register*. A preview shows the effect on counts and label before commit, and the count updates after it.
- **Verification sheet:** a print preview of held rows and sampled rows, with result boxes. Entering a result attaches it as evidence.
- **Release:** label, comparison, counts, roll-forward, limits, included files, the three digests and releaseId (copyable). Download and print actions sit here. Earlier releases are listed in history, never marked current.
- **Hero:** **18 = 18 · 1 held · Reviewed with holds**, with the orphan loan pinned and the *Print verification sheet* action next to it.
- **Mobile:** one pane at a time, with persistent case context and tabs for Issue, Record and Source. The primary action stays visible without covering data. No affordance relies on hover. This comes after the critical path.

## Treatments

**Matching counts with held rows.**
- The summary strip reads `Control (Branch MAIN, 18 Apr 2026): 18 · Accepted 18 · Held 1 · Possible total 18–19`.
- An Oxblood status chip with icon reads "Totals agree. 1 loan unaccounted. Not complete."
- A green tick appears only beside "Rows matched to report: 18 of 18".
- The held row is pinned at the top of the issue list, and the release button reads "Release: Reviewed with holds".

**Ambiguous dates.**
- Candidate formats appear side by side with their invalid-value counts, for example "DD/MM: 0 invalid · MM/DD: 7 invalid (16/04/26)", plus the rows whose disposition differs between them.
- When the evidence is not decisive, nothing is preselected and the differing rows are flagged policy-sensitive.
- Every date derived from a policy carries a policy badge.
- D-typed dates are labelled "stored as YYYYMMDD; no format choice needed".

**Code pages.**
- The preview shows only rows with bytes at or above 0x80, as two decodes side by side with the differing characters highlighted and the raw hex beneath ("Søren's" under CP850, "S¢ren's" under CP437).
- When no high-bit bytes exist, the pane says "No non-ASCII bytes; the code page affects no value."

**Impaired coverage.**
- Each source shows a numeric line, for example `LOANS.DBF 24 of 24 rows · 0 bytes unread · Notes file missing: 3 notes unreadable (L-1007, L-1018, L-1020)`.
- Rows whose conclusion depends on a missing or unverified memo show "Needs note" and are held. The release limits list them.

**Stale decisions.**
- A banner names what changed and gives carried, stale and retired counts.
- Each stale decision opens a diff of the old and new evidence (bytes, typed values, line).

## Copy

| Situation | Copy |
|---|---|
| Scope mismatch | "The report is for Branch ANNEX on 18 April. This case covers Branch MAIN." |
| Missing memo | "The loan row was read. Its note file is missing." |
| Orphan | "This loan refers to a tool that is not in the live catalogue. Its catalogue record is marked deleted." |
| Why the report missed it | "The old system hid deleted catalogue records, so its report never listed this loan." |
| Unsupported version | "Header byte 0x8B (dBASE IV with memo) is outside the supported profiles. Nothing was changed." |
| Reading stopped | "Stopped at row 3,412 (byte 682,400). Nothing from this attempt was kept." |
| Autosave failed | "This browser could not save the case. Your review is still open. Download the case file before closing." |
| Read-only tab | "This case is open for editing in another tab. This tab is read-only." |
| Empty case | "Open the Cedar Street demo, or choose your library's files." |
| No issues | "No exceptions found. Coverage: 24 of 24 rows, 0 bytes unread." |

## Keyboard and accessibility

- **Shortcuts:** `J`/`K` next and previous issue; `Enter` open; `E` toggle source bytes; `1`-`4` choose a decision option; `P` preview; `Ctrl+Enter` commit; `Esc` close the viewer and return focus to the row; `/` filter; `?` list shortcuts. Single-key shortcuts work only while the issue list or record has focus, and can be turned off (WCAG 2.1.4).
- **Focus and announcements:** after a commit, focus moves to the next open issue and the count change is announced through an `aria-live` region (polite). Errors use an assertive region. Focus stays stable after the source viewer closes.
- **Structure:** a keyboard-operable grid with row and column headers; text equivalents for every visual comparison.
- **Zoom and motion:** at 200% zoom on a 1280 px window, the issue, evidence and primary action remain reachable without horizontal scrolling. Reduced-motion preference suppresses animation.

## Print

- `handoff.html` fits A4 and Letter. Page 1 carries the label, digests, count ledger, comparison, roll-forward, limits and next owner. Held and excluded rows follow, then the accepted register.
- Table headers repeat across pages, rows never split, and no meaning depends on colour. IDs and dates are monospace.
- The verification sheet starts on its own page, with check boxes and date and signature lines.

## Polish criteria

| Criterion | Check |
|---|---|
| One-glance hero | 3 of 3 viewers who did not build the app state the discrepancy and the next action from the hero screen within 10 seconds |
| Accessibility | axe reports 0 serious or critical violations on setup, review, decision, release and verify screens |
| Keyboard | A recorded keyboard-only run completes the full Cedar Street journey |
| Zoom | 200% at 1280 px passes the reachability rule above |
| Commit feedback | Count change announced, focus moved, no layout shift |
| Print | No clipped columns in A4 or Letter preview; label and digests on page 1 |
| Consistency | Tabular numerals; icon plus word on every status; contrast at or above 4.5:1 confirmed by tooling |
