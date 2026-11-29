import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { dirname } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from 'playwright';
import { boot, decide, release, verifyReplay } from './release.mjs';

if (process.platform !== 'win32') throw new Error('The NVDA journey uses an interactive Windows session.');
const run = promisify(execFile);
const results = new URL('../../test-results/lc-07-at/', import.meta.url);
await mkdir(results, { recursive: true });
const nvda = fileURLToPath(new URL('portable/$PLUGINSDIR/app/nvda_noUIAccess.exe', results));
const logFile = fileURLToPath(new URL('speech-session.log', results));
const config = fileURLToPath(new URL('profile', results));
const runtimeEnv = { ...process.env, PROCESSOR_ARCHITECTURE: process.env.PROCESSOR_ARCHITECTURE ?? ({ x64: 'AMD64', arm64: 'ARM64', ia32: 'x86' })[process.arch] };
const keys = fileURLToPath(new URL('nvda-keys.ps1', import.meta.url));
const browser = await chromium.launch({ headless: false, args: ['--force-renderer-accessibility'] });
let ownedReader = false;
let browserProcess;
const checks = [];
const focusWait = Number(process.env.LASTCOPY_NVDA_FOCUS_WAIT ?? 0);

async function speech() {
  try { return (await readFile(logFile, 'utf8')).split(/\r?\n/u).filter((line) => line.trimStart().startsWith('Speaking ')); }
  catch (error) { if (error?.code === 'ENOENT') return []; throw error; }
}
async function readWithNvda(label, operation, phrases) {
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
  const { page, network, errors } = await boot(context);
  const cdp = await browser.newBrowserCDPSession();
  const { processInfo } = await cdp.send('SystemInfo.getProcessInfo');
  await cdp.detach();
  browserProcess = processInfo.find(({ type }) => type === 'browser')?.id;
  assert.ok(browserProcess, 'Chromium browser process ID is unavailable.');

  assert.ok(Number.isInteger(focusWait) && focusWait >= 0 && focusWait <= 600);
  if (focusWait) console.log('Waiting for the Last Copy · Archive workbench Chrome for Testing window to have Windows foreground focus.');
  await native(page, undefined, focusWait);
  console.log('Last Copy has foreground focus. Starting NVDA.');
  const previous = await stat(logFile).catch((error) => { if (error.code !== 'ENOENT') throw error; return null; });
  const reader = spawn(nvda, ['--minimal', '--disable-addons', '--no-sr-flag', '--log-level=12', '--lang=en',
    '--log-file=' + logFile, '--config-path=' + config], { cwd: dirname(nvda), env: runtimeEnv, windowsHide: true, stdio: 'ignore' });
  ownedReader = true;
  for (let i = 0; i < 20; i++) {
    const changed = await stat(logFile).catch(() => null);
    if (changed && changed.mtimeMs !== previous?.mtimeMs && (await readFile(logFile, 'utf8')).includes('NVDA initialized')) break;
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

  await readWithNvda('Skip link', async () => {
    await page.getByRole('link', { name: 'Skip to workbench' }).focus();
    await pause(300);
    await native(page, '{ENTER}');
    assert.ok(await main.evaluate((element) => element === document.activeElement));
  }, [/Skip to workbench/i, /link/i, /main landmark/i]);
  await readWithNvda('Browse mode landmark and heading', async () => {
    await native(page, '^{HOME}');
    await native(page, 'd');
    await native(page, 'd');
    await native(page, 'd');
    await native(page, 'h');
  }, [/landmark/i, /heading/i]);
  await readWithNvda('Setup heading on opening demo', async () => {
    await button('Open Cedar Street demo').click();
    await button('Review field mapping').waitFor();
  }, [/Cedar Street Tool Library/i, /heading/i]);
  await button('Review field mapping').click();
  await readWithNvda('Mapped code-page control', async () => {
    await main.getByLabel('Catalogue code page').focus();
  }, [/Catalogue code page/i, /combo box/i, /CP850/i]);
  await button('Confirm mappings').click();
  await readWithNvda('Case date form label', async () => {
    await main.getByLabel('Control date', { exact: true }).focus();
  }, [/Control date/i]);
  await button('Confirm case scope and dates').click();
  await button('Confirm printed scope').click();
  await page.getByText('Confirm reviewed lines together', { exact: true }).click();
  await button('Confirm all 19 pending lines').click();
  await button('Prepare comparison').click();
  await summary.getByText(/16 accepted · 3 historical/u).waitFor();

  await readWithNvda('Issue selection and input label', async () => {
    await issue('L-1017').focus();
    await pause(400);
    await native(page, '{ENTER}');
    await record.getByLabel('Rationale').focus();
  }, [/L-1017/i, /Item alias/i, /Rationale/i, /required/i]);
  await readWithNvda('Missing rationale blocks preview', async () => {
    await record.getByLabel('Next action').fill('Check the item evidence.');
    await record.getByRole('button', { name: 'Preview decision' }).focus();
    await native(page, '{ENTER}');
    assert.equal(await page.getByRole('heading', { name: 'Decision preview' }).count(), 0);
    assert.ok(await record.getByLabel('Rationale').evaluate((element) => element === document.activeElement));
  }, [/Rationale/i, /required|fill out/i]);
  await readWithNvda('Alias commit count and review focus', async () => {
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

  await readWithNvda('Held loan inspection', async () => {
    await button('Inspect L-1020').focus();
    await native(page, '{ENTER}');
    for (let i = 0; i < 5; i++) await native(page, '{DOWN}');
  }, [/L-1020/i, /Orphan loan/i, /Held/i, /Shelf check T-099/i]);
  await readWithNvda('Verification dialog and Escape restoration', async () => {
    await button('Print verification sheet').focus();
    await native(page, '{ENTER}');
    await page.getByRole('dialog', { name: 'Shelf-check verification sheet' }).waitFor();
    await pause(500);
    await native(page, '{ESC}');
    assert.ok(await button('Print verification sheet').evaluate((target) => target === document.activeElement));
  }, [/Shelf-check verification sheet.*dialog/i, /Print verification sheet.*button/i]);

  const artifact = await release(page);
  const measured = JSON.parse(await readFile(new URL('../../docs/proof/measured.json', import.meta.url), 'utf8'));
  assert.equal(artifact.manifest.app.build, measured.build, 'NVDA must run against the measured production build.');
  await readWithNvda('Replay announces digest match and hold', async () => {
    await verifyReplay(page, artifact, 1);
  }, [/Replay matched/i, /L-1020.*held/i]);
  await writeFile(new URL('checkpoints.json', results), JSON.stringify({
    reader: 'NVDA 2026.3.1', browser: 'Chromium ' + browser.version(), build: artifact.manifest.app.build,
    network, errors, checks,
  }, null, 2));
  assert.ok(checks.every(({ matched }) => matched), 'One or more NVDA speech checkpoints did not match.');
  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  console.log(checks.filter(({ matched }) => matched).length + ' of ' + checks.length + ' screen-reader checkpoints matched.');
} finally {
  if (ownedReader) await run(nvda, ['--quit'], { windowsHide: true }).catch(() => {});
  await browser.close();
}



