# AGY review of the LC-07 screen-reader protocol

2026-11-27 · Conversation `6d218c64-ee56-498e-afeb-ff56df026f74` · SUCCESS · 1 turn. AGY received a synthetic brief from a scratch directory. The response below is advisory.

Codex ran selected mapping and date fields, landmark and heading navigation, issue review, rationale validation, live decision and replay speech, and Escape from the in-app verification sheet. The in-app check covered the rendered preview. The native print dialog and NVDA Elements List were untested. Codex kept the independent viewer trial pending and documented the launch gates separately.

## AGY response

Here is a structured review and suggested criteria for the **Last Copy** local assistive-tech and launch handoff protocol, scoped to **NVDA speech + headed Chromium** with **no Kiro, no commits, no publishing, no account handling, and no speculative policies**.

---

## 1. Suggested Exact Pass/Fail Criteria (NVDA Speech + Headed Chromium)

> *Note: These are proposed verification criteria to evaluate during the live local test; no test execution or outcome is claimed.*

| Checkpoint | Exact Suggested Criteria |
| :--- | :--- |
| **Skip link** | Pressing `Tab` once after page load focuses a visible skip link; activating it (`Enter`) moves both keyboard focus and the NVDA cursor directly into `<main>` (or the primary `<h1>`), bypassing navigation without extra tab stops. |
| **Browse headings & landmarks** | In NVDA browse mode (`H`, `D`, and Elements List `NVDA+F7`), there is a single `<h1>`, no skipped heading levels (`h1 → h2 → h3`), and all major regions use distinct, labeled landmarks (`banner`, `navigation`, `main`, and named `region`s where needed) with no empty landmarks. |
| **Mapping & date form names** | Every mapping and date control has a unique programmatic accessible name (`<label for>` or `aria-labelledby`/`aria-label`), announces its role, name, and format/constraint hints (`aria-describedby`) in focus mode, and announces validation failures via `aria-invalid="true"` + associated error text. |
| **Issue inspection & mandatory rationale** | Expanding/selecting an issue announces its ID, status, and discrepancy details. Attempting to submit without a mandatory rationale blocks submission, moves focus to or announces the error summary immediately (`aria-live`), and binds the error message to the rationale input. |
| **16→17 live commit & focus** | Completing the `16→17` commit announces the updated state via an `aria-live` region without interrupting critical speech, reflects `17` in the DOM/accessibility tree, and leaves keyboard focus on a predictable, valid target (never dropped to `<body>`). |
| **18 matching printed (`L-1020` held, `T-099` shelf-check)** | In both the on-screen `18 matching` view and print layout, NVDA reads explicit programmatic labels/headers distinguishing matched items from **orphan `L-1020` (held)** and **shelf-check `T-099`** (status conveyed in text/semantics, not color or visual position alone). |
| **Focus return from print dialog** | Triggering print and then cancelling/closing the headed Chromium print dialog returns keyboard focus to the triggering control (or a documented post-print target) rather than resetting to the top of the page or `<body>`, with NVDA announcing the restored target. |
| **Replay speech** | Safe replay mode produces intelligible, non-overlapping NVDA speech: live announcements are paced/queued so consecutive state changes do not clobber each other, and replay controls expose accurate names and states (e.g., pressed/paused/step). |

---

## 2. Four Approved Local Outcomes

All four outcomes remain strictly local (no repo commits, no publishing):

1. **Actual use**: Complete end-to-end operator run in headed Chromium with NVDA speech active across all 8 checkpoints above.
2. **Recorded build fingerprint**: A deterministic local build identifier (e.g., build hash/version/timestamp) captured alongside the test log so the exact tested artifact is traceable.
3. **Synthetic archive**: A self-contained local fixture/archive (including synthetic cases such as orphan `L-1020` and shelf-check `T-099`) saved for repeatable verification.
4. **Safe replay**: A deterministic, read-only/side-effect-free replay path that reproduces UI state transitions and speech cues without mutating external or live state.

---

## 3. Uncoached 10-Second Viewer Gate (3 Independent Viewers)

- **Protocol**: Present the discrepancy state (e.g., `18 matching` with `L-1020` held and `T-099` shelf-check) to **3 independent viewers** with **zero coaching or prior explanation**.
- **Exact pass criteria**: Within **10 seconds** of initial exposure, **3 of 3 viewers** must independently state:
  1. **The discrepancy** (what is mismatched, held, or flagged—e.g., orphan `L-1020` held / `T-099` shelf-check), and
  2. **The next action** to take.
- **Logging**: Record elapsed seconds and verbatim phrasing per viewer. Any viewer failing either item or exceeding 10s fails the gate until copy/hierarchy is clarified.

---

## 4. Pre-Launch Split: Owner vs. Implementation Tasks

### What the Owner Does
- **Run the NVDA + headed Chromium walkthrough** against all 8 checkpoints and record pass/fail per criterion.
- **Record the local build fingerprint** for the exact build tested.
- **Verify the synthetic archive and safe replay** run locally with no side effects.
- **Facilitate the 3-viewer 10-second uncoached test** and log timing + verbatim answers.
- **Make the go/no-go handoff sign-off** locally (no Kiro, no commits, no publishing, no account setup).

### Implementation Tasks Before Launch
- **Skip link & landmarks**: Ensure `<main>` is programmatically focusable (`tabindex="-1"` if needed), the skip link is visible on focus, and heading/landmark hierarchy is clean.
- **Form & rationale accessibility**: Verify programmatic labels, `aria-describedby` format hints, `aria-invalid`, and live/focus-managed mandatory rationale errors on mapping, date, and issue-inspection forms.
- **Live commit & print focus**: Verify `16→17` `aria-live` announcement and post-commit focus target; verify focus restoration after closing Chromium's print dialog.
- **18 matching & print semantics**: Ensure orphan `L-1020` (held) and shelf-check `T-099` use explicit text/ARIA/table semantics in both screen and print views so both NVDA and uncoached viewers identify discrepancy and next action within 10s.
- **Replay & local artifacts**: Ensure replay speech queuing does not drop or overlap announcements, and confirm the local build fingerprint, synthetic archive, and safe replay mode are bundled and isolated.

