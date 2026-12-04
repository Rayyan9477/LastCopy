# LC-07 native browser and screen-reader retest consultation

2026-11-27 · AGY CLI conversation `9aee3cb3-a282-4637-9cda-02b9d04437c9` · SUCCESS. AGY received a synthetic summary without application data or Windows event contents.

Codex bound the native key guard to the Playwright-launched Chromium process and waited for foreground input before starting NVDA. A guard runs before each native key. The user brought the window forward during the run. For Firefox, Codex retested the relocated Playwright binary and verified a Mozilla-signed stock build with a fresh profile through official geckodriver. Both Windows Firefox processes exited before navigation. The alternative hypotheses below were advisory. No Windows security settings or policies were changed.

## AGY response

### 1. NVDA 2026.3.1 + Headed Chromium Foreground Handoff

Windows enforces foreground-lock rules (`SetForegroundWindow` restrictions): if the Node/test runner does not own foreground rights (e.g., another window became active after Chromium spawned), CDP `page.bringToFront()` only flashes the taskbar or activates the tab internally without moving Windows `GetForegroundWindow()` or DOM focus.

**Recommended foreground-only operator handoff:**
1. **Bind to the exact test process, not any browser window**
   - Avoid matching by generic class (`Chrome_WidgetWin_1`) or loose title alone, which can match an unrelated browser instance.
   - Tag the test page with a unique per-run `document.title` token (e.g., run ID/nonce) and anchor OS window discovery to the Playwright-launched Chromium process tree (parent/browser PID via `GetWindowThreadProcessId` + `IsWindowVisible` + `!IsIconic`).
2. **Use an explicit operator handoff gate instead of blind focus stealing**
   - After navigation, optionally call `page.bringToFront()` once, then enter a bounded poll loop (e.g., 200 ms interval, 30–60 s timeout) prompting the operator to click inside or Alt+Tab to the window bearing the unique run token.
   - Only proceed once **all** checks pass simultaneously across two consecutive polls:
     - **OS proof:** `GetForegroundWindow()` HWND belongs to the spawned Playwright Chromium PID tree and its `GetWindowText` contains the unique per-run title token.
     - **DOM proof:** `page.evaluate(() => document.hasFocus() && document.visibilityState === 'visible')` returns `true`.
3. **Deterministic entry focus + per-step guard**
   - Once OS + DOM foreground is proven, explicitly move focus to a known starting element (e.g., `locator.focus()` or `document.body.focus()`) so NVDA enters at a predictable landmark without needing an extra click.
   - Keep your native key guard directly before **every** `SendKeys` burst (re-checking exact PID HWND + `document.hasFocus()`), aborting immediately on mismatch so keys never land in another app.
   - Confirm NVDA and the test Chromium process run at the **same Windows integrity level** (neither elevated while the other is standard user), or UIPI will block synthetic keys / AT hooks.

---

### 2. Windows Firefox Immediate Exit Code 0 — Ranked Hypotheses & Portable Fallback

Because Playwright Firefox 159, two older cached builds, **and** direct `firefox.exe --headless --screenshot` all exit `0` with no output before navigation—while WSL Firefox passes—the cause sits in the Windows host environment/process layer rather than a single Firefox build or app bundle.

#### Ranked isolation hypotheses (most likely first)
1. **Launcher-process handoff / silent remote-instance exit (`-no-remote` / existing `firefox.exe` / GUI detachment)**
   - On Windows, `firefox.exe` uses a launcher process and instance remoting. If an existing/orphaned `firefox.exe` (or profile lock) intercepts the call, or `--wait-for-browser` / `-no-remote -profile <fresh-empty-dir>` is absent on direct CLI calls, the parent launcher exits `0` immediately with no stdout/stderr.
   - *Quick read-only check:* Check `Get-Process firefox` first; invoke directly with `-no-remote -wait-for-browser -console -profile <fresh-temp-dir>` in a clean env.
2. **Host-wide Windows security control / DLL injection killing the child browser process while launcher returns `0`**
   - Endpoint security (Defender ASR, Exploit Protection CFG/ACG/EAF, AppLocker/WDAC, EDR) or injected third-party DLLs commonly block/terminate the sandboxed Firefox child or launcher handoff on the Windows host while WSL Linux stays unaffected.
   - *Quick read-only check:* Run with `MOZ_LOG=LauncherProcess:5,Startup:5` and `MOZ_LOG_FILE=<temp-log>` (plus `MOZ_DISABLE_LAUNCHER=1` or `-wait-for-browser` if testing launcher bypass) and inspect Windows Event Viewer (`Application`, Defender, AppLocker logs) for silent blocks.
3. **Shared Windows host environment / DLL shadowing / policy state**
   - Inherited `MOZ_*` / `XPCOM_*` / `NSS_*` variables, `PATH` entries shadowing `vcruntime140.dll` / `nss3.dll` / `mozglue.dll`, or `HKLM`/`HKCU\Software\Policies\Mozilla\Firefox` enterprise policies apply uniformly across all three cached binaries.
   - *Quick read-only check:* Launch from a stripped environment (`PATH` reduced to `System32` + the binary dir, all `MOZ_*` cleared).
4. **Windows graphics/sandbox initialization abort inside early startup**
   - Less likely to yield exit `0` across both headed and headless modes unless masked by the launcher process (hypothesis 1/2), but worth checking in `MOZ_LOG_FILE` once `--wait-for-browser` is confirmed.

#### Portable Mozilla stock Firefox + supported WebDriver fallback
Playwright cannot drive stock Mozilla Firefox directly because stock builds lack Playwright's **Juggler** protocol patches. To preserve full Windows host Firefox coverage without touching system state or installing anything:
- **Browser binary:** Extract a stock Mozilla Firefox Windows package into a local non-system directory (no installer execution, no registry/service install) and pass `-no-remote -profile <per-run-temp-dir>` (and `-headless` when headless).
- **Supported automation driver:** Pair it with standalone **`geckodriver.exe`** driving **W3C WebDriver + WebDriver BiDi** (`webSocketUrl: true` via a standard WebDriver client such as Selenium 4 or WebdriverIO) pointed at `moz:firefoxOptions.binary = <portable firefox.exe>`.
- **Coverage preserved:** Real host Windows Firefox execution, Web Workers (including module workers, cancel/termination, retry), `Blob`/File APIs, IndexedDB/OPFS, `localStorage`, reloads, console/uncaught `pageerror` streams (via BiDi `log.entryAdded`), and DOM assertions against the exact built static server URL.

---

### 3. State Boundary Across the Three Verification Tiers

| Tier | Entry State | Allowed State Mutation | Exit / Teardown Boundary |
| :--- | :--- | :--- | :--- |
| **1. Smoke** | Fresh empty `--profile` dir (or wiped origin storage: IndexedDB, OPFS, `localStorage`, `sessionStorage`), zero running workers. | Boot built app, verify zero console/page errors, verify worker script loads and basic ready UI mounts. | **Hard reset:** wipe origin storage or discard context/profile. Do **not** carry smoke state into Tier 2. |
| **2. Worker Cancel / Retry (Both Profiles)** | Clean origin storage + fresh page load **per format profile** (isolate Profile A and Profile B into separate contexts/storage wipes so schema/worker state from Profile A cannot contaminate Profile B). | **Cancel:** dispatch worker, abort mid-flight, assert worker stops / stale messages are ignored, no committed release state or leaked locks remain.<br>**Retry (in-session, no reload):** re-run the *same* profile cleanly to completion and assert exact counts/state without duplicate rows or stale progress. | **Hard reset:** close contexts and wipe origin storage (or rotate `--profile` dir). Do **not** reuse dirty/cancelled Tier 2 storage to seed Tier 3 unless explicitly testing crash recovery. |
| **3. Reopen / Replay** | Split explicitly into two sub-boundaries:<br>**(a) In-origin reopen:** seeded from a clean committed run in Session A.<br>**(b) Artifact replay:** fresh empty profile + cleared origin storage importing only the exported artifact/manifest. | **(a)** Close tab/relaunch `geckodriver` reusing the **same** `--profile` dir + origin and verify persisted state/manifest rehydrates identically.<br>**(b)** Replay from exported manifest/bundle in a zero-prior-state session to prove no hidden dependency on in-memory or prior session storage. | Dispose temporary `--profile` dirs after test completion; keep source fixtures read-only. |

