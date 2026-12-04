# Decision validation and release verification

Measured December 3, 2026 on build `851ab145061c2bb273e37a2806702015afc1b54364173aaeef93f84a712b42b9`.

## Verified behavior

- Opening a case and replaying its originals apply current review rules to the recorded decisions. An unsupported administrative closure stays held. Standalone integrity rejects dispositions that contradict the active journal and checks the independent evidence behind recorded closures.
- Standalone integrity checks the manifest shape and derived limits and rejects unsupported printable markup. It regenerates the handoff for a release recorded on this build. Exact-source replay regenerates both printables. The handoff includes the printed scope and open comparison issues even when the counts agree.
- Intake handles sideways report text, split text runs, memo selection and NUL-filled return dates under the confirmed convention. Unsupported code-page marks retain their risk signal. Catalogue matching survives a missing catalogue branch, and a reviewer can explicitly accept a loan with an unrecorded borrower reference.
- Five Verify and Open focus transitions reached named headings. The bundled example retained its heading focus. The app's in-browser verification path is **Verify release → Load Cedar Street release → Use Cedar Street originals**.

## Results

- Typecheck and **207 tests** passed. The 69-file approved answer key verified, and reproduction matched all 70 binary inputs. The isolated build and workspace build produced 11 byte-identical static assets.
- Windows Chromium 159.0.8154.6 and WSL Firefox 159.0 saved, reopened and replayed both profiles. Cedar Street went from **16 to 18 accepted with L-1020 held for Shelf check T-099**. Each profile's receipt matched byte for byte across both browsers. DBT SHA-256 `b91edf8daf0c0c576128385e513189ffc715bb3810693002e16ad1c5fc1ad5b5`. FPT SHA-256 `a89e1a308692e3effc2d67f446aba2c342e00afe1a5f9c3d3efe4409e0d803f4`.
- Chromium passed A4 and Letter prints, keyboard navigation, 200% reflow and 12 axe-core scans with zero serious or critical findings. Both browsers passed the 390 px reviewed case. NVDA 2026.3.1 and Google Chrome 158.0.8127.37 passed **14 of 14 speech checkpoints**, including the updated shelf row and native Enter receipt download. [Screen-reader record](../nvda-2026-12-03.json)
- The two local ZIPs were rebuilt and verified after extraction. The evidence kit checker rejected a duplicate release ZIP entry. The packages and checksums are retained under `test-results/lc-07/dec3-round/final-packages/`. The bundled app path above provides access to the synthetic case without external downloads.

Codex implemented the domain, persistence and verification changes and ran the isolated production checks. Antigravity CLI implemented the intake and focus changes and independently reviewed the core verification logic. A separate Kiro CLI session recorded both startup hooks. [Later saved-case verification](lc-07-dec4-case-lineage.md) · [Kiro hook evidence](../kiro-hooks/2026-12-03-session-start.json) · [Build log](../build-log.md)
