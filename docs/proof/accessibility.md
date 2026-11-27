# Accessibility checks

Measured 2026-11-27 on production build 9ae53df8325c1a65125e81ac18c51c65dea48f1c0616d396fe3b67a0712d0d29 in Chromium 159.0.8154.6. Firefox 159.0 on local Ubuntu/WSL also passed the release and replay journey.

- Axe-core 4.14.0 returned zero violations across 12 states, including archive setup, mapping, report confirmation, review, decision preview, the sheet dialog, release, and verification. Those runs included a 200% zoom state and forced colors with reduced motion. The populated proof page was audited after the evidence was bundled and also returned zero violations.
- The keyboard-only journey entered decisions, saved the case, attached it again, released, and verified/replayed the export. File choosers opened by keyboard and Playwright supplied the original local files. Tab, Enter, J/K, E, Escape and Ctrl+Enter were exercised. The first commit advanced focus to an issue, updated the polite count status, and preserved the summary height. The verification sheet returned focus to its trigger on Escape.
- Real per-tab browser zoom was set to 200% in a disposable Chromium profile. The 1262 CSS px viewport became 631 CSS px, with 631 CSS px document width. Tab controls switched between Issues, Record and Source and the primary sheet action remained reachable.
- The first scan found a report pane that could scroll without receiving focus. Later scans caught the overly nested main landmark, a blank action-column header, and insufficient masthead contrast in forced colors. Each finding was fixed and the final audit rerun.
- Printed release handoff and sheet passed A4 and Letter glyph bounds and page-one digest checks. The in-app preview produced a populated PDF with the L-1020 and T-099 shelf checks, date boxes and the three digests.
- Manual assistive-technology checks and the ten-second trial with three independent viewers have no recorded observations. The automated tests establish the checks above.

Reproduce with npm run build, serve the production preview on 127.0.0.1:4187, then run npm run test:polish. Machine results are written to test-results/lc-06.
