# Open implementation issues

| Owner / gate | Evidence and required resolution |
|---|---|
| User and Kiro, M0 / LC-01 A | Kiro access, models and credit status remain unverified. Create steering, the LC-01 spec and hooks in Kiro. Corpus tooling proceeded through the documented fallback and carries no Kiro authoring evidence. |
| Codex, LC-01 B and C | Closed on 2026-11-26. The user approved the verified 69-file answer key. The build log records the checksum and approval before parser work. |
| Codex, LC-01 C and D | dbfread does not apply Visual FoxPro null flags to populated date bytes. Use two independent checks: dbfread for typed payloads and an explicit structural oracle for value state and deletion order. See capabilities.md. Accept the gate only when the combined checks prove the ledger states. |
| Codex, LC-01 D | The Microsoft vs.80 table page retrieved on Nov 25 uses conflicting version literals, contrary to the current note in ARCHITECTURE.md. ARCHITECTURE.md now distinguishes the vs.71 and vs.80 renderings. The capability matrix now names the corroborating sources and observed boundaries. |
| Codex and AGY, LC-04 control membership | Closed on 2026-11-27. The cohort uses the control date independently of cutover. V3 R03 and V2-O2 R22 are open at control and historical at cutover in the relevant cases. Tests assert both movements and the membership swap. |
| Codex and AGY, LC-04 evidence closure | Closed on 2026-11-27. The reviewer records an administrative closure and cites the dated observation. No historical return date is inferred. Existing comparable printed membership survives the closure and is shown as a separate adjustment. |

