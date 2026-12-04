import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { dirname, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from 'playwright';
import { assertReplayReceipt, boot, decide, release, replayReceiptLabel } from './release.mjs';

if (process.platform !== 'win32') throw new Error('The NVDA journey uses an interactive Windows session.');
const run = promisify(execFile);
const results = new URL('../../test-results/lc-07-at/', import.meta.url);
await mkdir(results, { recursive: true });
const nvda = process.env.LASTCOPY_NVDA_EXECUTABLE ?? fileURLToPath(new URL('portable/$PLUGINSDIR/app/nvda_noUIAccess.exe', results));
const attempt = await mkdtemp(fileURLToPath(new URL('attempt-', results)));
const logFile = join(attempt, 'speech-session.log');
const config = join(attempt, 'profile');
await mkdir(config);
await writeFile(join(config, 'nvda.ini'), '[update]\nautoCheck = False\nstartupNotification = False\n');
const runtimeEnv = { ...process.env, PROCESSOR_ARCHITECTURE: process.env.PROCESSOR_ARCHITECTURE ?? ({ x64: 'AMD64', arm64: 'ARM64', ia32: 'x86' })[process.arch] };
const keys = fileURLToPath(new URL('nvda-keys.ps1', import.meta.url));
const channel = process.env.LASTCOPY_CHROME_CHANNEL;
const browser = await chromium.launch({ headless: false, channel, args: ['--force-renderer-accessibility'] });
let ownedReader = false;
let browserProcess;
const checks = [];
const focusWait = Number(process.env.LASTCOPY_NVDA_FOCUS_WAIT ?? 0);
let build;
let network = [];
let errors = [];
let download;

async function saveAttempt(status, error) {
  await writeFile(join(attempt, 'checkpoints.json'), JSON.stringify({
    reader: 'NVDA 2026.3.1', browser: (channel === 'chrome' ? 'Google Chrome ' : 'Chromium ') + browser.version(), build,
    status, error, network, errors, checks, download,
  }, null, 2) + '\n');
}

async function speech() {
  try { return (await readFile(logFile, 'utf8')).split(/\r?\n/u).filter((line) => line.trimStart().startsWith('Speaking ')); }
  catch (error) { if (error?.code === 'ENOENT') return []; throw error; }
}
async function readWithNvda(page, label, operation, phrases) {
  // Programmatic focus changes are silent when Windows has moved to another window.
  await native(page, undefined);
  const start = (await speech()).length;
  await operation();
  let lines = [];
  for (let count = 0; count < 12; count += 1) {
    await pause(300);
    lines = (await speech()).slice(start);
    if (phrases.every((phrase) => lines.some((line) => phrase.test(line)))) break;
  }
  const matched = phrases.every((phrase) => lines.some((line) => phrase.test(line)));
  checks.push({ label, matched, expected: phrases.map((pattern) => pattern.source), utterances: lines });
  console.log((matched ? 'PASS ' : 'CHECK ') + label + ' (' + lines.length + ' speech events)');
}
async function native(page, key, waitSeconds = Math.min(focusWait, 30)) {
  await page.bringToFront();
  const args = ['-NoLogo', '-NoProfile', '-NonInteractive', '-File', keys, '-BrowserProcessId', String(browserProcess), '-WaitSeconds', String(waitSeconds)];
  if (key) args.push('-Keys', key);
  await run('powershell.exe', args, { windowsHide: true });
}

try {
  try {
    await run(nvda, ['--check-running'], { windowsHide: true });
    throw new Error('NVDA is already running. Use a fresh audit session.');
  } catch (error) {
    if (error?.code !== 1) throw error;
  }
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1280, height: 900 } });
  const observed = await boot(context);
  const { page } = observed;
  ({ network, errors } = observed);
  const cdp = await browser.newBrowserCDPSession();
  const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
  await cdp.detach();
  browserProcess = processInfo.find(({ type }) => type === 'browser')?.id;
  assert.ok(browserProcess, 'Chromium browser process ID is unavailable.');

  assert.ok(Number.isInteger(focusWait) && focusWait >= 0 && focusWait <= 600);
  console.log('NVDA evidence directory: ' + attempt);
  if (focusWait) console.log('Waiting for the Last Copy · Archive workbench browser window to have Windows foreground focus (PID ' + browserProcess + ').');
  await native(page, undefined, focusWait);
  console.log('Last Copy has foreground focus. Starting NVDA.');
  const reader = spawn(nvda, ['--minimal', '--disable-addons', '--no-sr-flag', '--log-level=12', '--lang=en',
    '--log-file=' + logFile, '--config-path=' + config], { cwd: dirname(nvda), env: runtimeEnv, windowsHide: true, stdio: 'ignore' });
  ownedReader = true;
  for (let i = 0; i < 20; i++) {
    const log = await readFile(logFile, 'utf8').catch((error) => { if (error.code === 'ENOENT') return ''; throw error; });
    if (log.includes('NVDA initialized')) break;
    if (reader.exitCode !== null) throw new Error('Portable NVDA exited with ' + reader.exitCode);
    await pause(400);
  }
  assert.match(await readFile(logFile, 'utf8'), /NVDA initialized/u);
  await native(page, undefined, focusWait);
  const main = page.locator('main:visible');
  const button = (name) => page.getByRole('button', { name, exact: true });
  const record = page.getByRole('region', { name: 'Record inspection' });
  const summary = page.getByRole('region', { name: 'Reconciliation summary' });
  const issue = (id) => page.getByRole('complementary', { name: 'Review issues' }).getByRole('button', { name: new RegExp(id) });

  await readWithNvda(page, 'Skip link', async () => {
    await page.getByRole('link', { name: 'Skip to workbench' }).focus();
    await pause(300);
    await native(page, '{ENTER}');
    assert.ok(await main.evaluate((element) => element === document.activeElement));
  }, [/Skip to workbench/i, /link/i, /main landmark/i]);
  await readWithNvda(page, 'Browse mode landmark and heading', async () => {
    await native(page, '^{HOME}');
    await native(page, 'd');
    await native(page, 'd');
    await native(page, 'd');
    await native(page, 'h');
  }, [/landmark/i, /heading/i]);
  await readWithNvda(page, 'Setup heading on opening demo', async () => {
    await button('Open Cedar Street demo').focus();
    await native(page, '{ENTER}');
    await button('Review field mapping').waitFor();
  }, [/Cedar Street Tool Library/i, /heading/i]);
  await button('Review field mapping').click();
  await readWithNvda(page, 'Mapped code-page control', async () => {
    await main.getByLabel('Catalogue code page').focus();
  }, [/Catalogue code page/i, /combo box/i, /CP850/i]);
  await button('Confirm mappings').click();
  await readWithNvda(page, 'Case date form label', async () => {
    await main.getByLabel('Control date', { exact: true }).focus();
  }, [/Control date/i]);
  await button('Confirm case scope and dates').click();
  await button('Confirm printed scope').click();
  await page.getByText('Confirm reviewed lines together', { exact: true }).click();
  await button('Confirm all 19 pending lines').click();
  await button('Prepare comparison').click();
  await summary.getByText(/16 accepted · 3 historical/u).waitFor();

  await readWithNvda(page, 'Issue selection and input label', async () => {
    await issue('L-1017').focus();
    await pause(400);
    await native(page, '{ENTER}');
    await record.getByLabel('Rationale').focus();
  }, [/L-1017/i, /Item alias/i, /Rationale/i, /required/i]);
  await readWithNvda(page, 'Missing rationale blocks preview', async () => {
    await record.getByLabel('Next action').fill('Check the item evidence.');
    await record.getByRole('button', { name: 'Preview decision' }).focus();
    await native(page, '{ENTER}');
    assert.equal(await page.getByRole('heading', { name: 'Decision preview' }).count(), 0);
    assert.ok(await record.getByLabel('Rationale').evaluate((element) => element === document.activeElement));
  }, [/Rationale/i, /required|fill out/i]);
  await readWithNvda(page, 'Alias commit count and review focus', async () => {
    await decide(page, 'L-1017', [['Loan R17', 'accept-open']], 'The live catalogue and printed line identify T-007.');
    await summary.getByText(/17 accepted · 3 historical/u).waitFor();
  }, [/17 accepted/i, /Decision committed/i]);
  await decide(page, 'L-1018', [['Loan R18', 'accept-open'], ['Loan R19', 'exclude']], 'The item and issue date match the printed line.');
  await decide(page, 'L-1021', [['Loan R21', 'exclude']], 'Deletion flag and the separate L-1005 printed entry.');
  await page.getByText('Exclusion policy', { exact: true }).click();
  await page.getByLabel('Policy rationale').fill('Exclude unreferenced deleted catalogue items.');
  await button('Preview exclusion policy').click();
  await button('Commit decision').click();
  await page.getByText('Decision committed.', { exact: true }).waitFor();
  await decide(page, 'L-1020', [], 'Item record deleted; tool location unknown.', 'Shelf check T-099.');
  await decide(page, 'T-099', [], 'Item record deleted; tool location unknown.', 'Shelf check T-099.');
  await summary.getByText(/18 accepted · 3 historical · 2 excluded · 1 held/u).waitFor();

  await readWithNvda(page, 'Held loan inspection', async () => {
    await button('Inspect L-1020').focus();
    await native(page, '{ENTER}');
    for (let i = 0; i < 5; i++) await native(page, '{DOWN}');
  }, [/L-1020/i, /Orphan loan/i, /Held/i, /Shelf check T-099/i]);
  const sheet = page.getByRole('dialog', { name: 'Shelf-check verification sheet' });
  await readWithNvda(page, 'Verification dialog opens', async () => {
    await button('Print verification sheet').focus();
    await native(page, '{ENTER}');
    await sheet.waitFor();
  }, [/Shelf-check verification sheet.*dialog/i]);
  const shelfRow = sheet.getByRole('row', { name: /L-1020/u });
  const shelfRowIndex = await shelfRow.evaluate((row) => row.rowIndex);
  assert.ok(shelfRowIndex > 0, 'Expected the held loan in a table body row.');
  assert.match(await shelfRow.innerText(), /Tile saw 7in\s+M-0020\s+Held row\s+Shelf check T-099\./u);
  await readWithNvda(page, 'Shelf-check table headers and held loan details', async () => {
    await native(page, 't');
    // Quick navigation lands on this table's caption. Step into the first header cell.
    await native(page, '{DOWN}');
    for (let row = 0; row < shelfRowIndex; row++) {
      await pause(400);
      await native(page, '^%{DOWN}');
    }
    for (let column = 0; column < 3; column++) {
      await pause(400);
      await native(page, '^%{RIGHT}');
    }
  }, [/L-1020/i, /Tool/i, /Tile saw 7in/i, /Borrower ref/i, /M-0020/i,
    /Selection and check/i, /Held row/i, /Shelf check T-099/i]);
  await readWithNvda(page, 'Escape restores focus to the print control', async () => {
    await native(page, '{ESC}');
    await sheet.waitFor({ state: 'hidden' });
    assert.ok(await button('Print verification sheet').evaluate((target) => target === document.activeElement));
  }, [/Print verification sheet.*button/i]);

  const artifact = await release(page);
  const measured = JSON.parse(await readFile(new URL('../../docs/proof/measured.json', import.meta.url), 'utf8'));
  build = artifact.manifest.app.build;
  assert.equal(build, measured.build, 'NVDA must run against the measured production build.');
  const receiptButton = button(replayReceiptLabel);
  await button('Verify release').click();
  assert.equal(await receiptButton.count(), 0);
  await page.getByLabel('Choose release files').setInputFiles(artifact.zip);
  await button('Check integrity').click();
  await page.getByRole('heading', { name: '✓ Integrity passed' }).waitFor();
  assert.equal(await receiptButton.count(), 0);
  const replayButton = button('Use Cedar Street originals');
  await readWithNvda(page, 'Replay announces match, hold and receipt availability', async () => {
    await replayButton.focus();
    await native(page, '{ENTER}');
    await page.getByRole('heading', { name: '✓ Replay matched' }).waitFor();
    const replay = await page.getByRole('region', { name: 'Replay result' }).innerText();
    assert.match(replay, /L-1020 held/u);
    assert.ok(replay.includes(artifact.manifest.businessDigest));
  }, [/Replay matched.*L-1020.*held.*Replay receipt available/i]);
  const replayHeading = page.getByRole('heading', { name: '✓ Replay matched' });
  await readWithNvda(page, 'Replay receipt button and sharing disclosure', async () => {
    assert.ok(await replayHeading.evaluate((target) => target === document.activeElement));
    await native(page, '{TAB}');
    assert.ok(await receiptButton.evaluate((target) => target === document.activeElement));
  }, [/Download replay receipt.*button/i, /reviewer.entered next actions/i, /before sharing/i]);
  assert.ok(await receiptButton.evaluate((target) => target === document.activeElement));
  const [file] = await Promise.all([page.waitForEvent('download'), native(page, '{ENTER}')]);
  const name = file.suggestedFilename();
  const buffer = await readFile(await file.path());
  const bytes = await assertReplayReceipt(page, artifact, { name, buffer });
  await writeFile(join(attempt, name), bytes);
  download = { name, sha256: createHash('sha256').update(bytes).digest('hex'), method: 'native Enter' };
  console.log('PASS Native Enter downloaded the verified replay receipt.');
  assert.ok(checks.every(({ matched }) => matched), 'One or more NVDA speech checkpoints did not match.');
  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  await saveAttempt('passed');
  console.log(checks.filter(({ matched }) => matched).length + ' of ' + checks.length + ' screen-reader checkpoints matched.');
} catch (error) {
  await saveAttempt('incomplete', error.message);
  throw error;
} finally {
  if (ownedReader) await run(nvda, ['--quit'], { windowsHide: true }).catch(() => {});
  await browser.close();
}



