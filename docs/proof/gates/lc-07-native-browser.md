# Native Windows browser retest

2026-11-27 · Last Copy production build `7684391e186089cc57143befef20426fc8f00c0f74b66bbd27fb23f8e8fe2893`.

## Firefox startup

| Probe | Observed |
|---|---|
| Playwright Firefox 159.0 on Windows | The same build exited with code 0 after relocation to the project test directory. Playwright never created a page. |
| Stock Mozilla Firefox 161.0 on Windows | The package matched Mozilla's published SHA-512. The installer and extracted executable had valid Mozilla Authenticode signatures. The package was extracted in the project test directory, with no system installation. |
| Official geckodriver 0.37.1 on Windows | The driver started and received a session request. Mozilla Firefox exited with status 0 before the WebDriver session formed. A repeat with a fresh project-local profile root and neutral Mozilla environment failed the same way. |
| Direct stock screenshot probe | The command was blocked by the execution approval policy. The WebDriver attempt provided the separate startup observation above. |
| Recent event logs | No Firefox-related events matched the queried Application, Code Integrity or Defender samples. The AppLocker query did not produce inspectable results. The Windows startup cause remains undetermined. |

The Windows native worker and replay checks could not start. The [LC-07 local gate](lc-07-local.md) records separate Ubuntu/WSL Firefox worker and replay evidence, including L-1020 held at 18 accepted. [Mozilla checksum](https://releases.mozilla.org/pub/firefox/releases/161.0/SHA512SUMS) · [Official geckodriver release](https://github.com/mozilla/geckodriver/releases/tag/v0.37.1)

[AGY CLI consultation](../../../references/agy/2026-11-27-lc07-browser-retest.md)

## NVDA focus and local reproduction

Create or use the local production preview at `http://127.0.0.1:4187/` and run this from the project root in PowerShell:

```powershell
$env:LASTCOPY_NVDA_FOCUS_WAIT = '300'
node tests/e2e/screen-reader.mjs
```

If Windows keeps another app in front, select the headed **Last Copy · Archive workbench** Chrome for Testing window and leave it in front until the run completes. The runner validates the owning Chromium process and the window title before starting the reader and before keyboard input. Successful receipts include the release build and enforce parity with the measured proof build.

The user brought the test browser forward. On the retry NVDA passed six speech checkpoints covering the skip link, landmarks and headings, demo setup, code-page control, control date and the issue/rationale label. Before the missing-rationale checkpoint the OS foreground check failed, and the runner stopped without sending the key. The final attempt waited five minutes for the dedicated browser to regain foreground focus and timed out before starting NVDA. The complete 11-checkpoint receipt remains bound to the prior build. [Accessibility record](../accessibility.md)

## Closeout follow-up

The stock Firefox 161.0 package also exited with status 0 in a headed GeckoDriver 0.37.1 session using a fresh local profile root. The next NVDA attempt waited 330 seconds for the dedicated Chromium window and timed out before starting NVDA. The timed-out attempt sent no keys. [LC-07 closeout](lc-07-closeout.md)
