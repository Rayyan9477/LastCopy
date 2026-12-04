import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const port = 4197;
const origin = process.env.LASTCOPY_TEST_URL ?? `http://127.0.0.1:${port}/`;
const fixture = (name) => fileURLToPath(new URL('../../fixtures/golden/cedar-street/' + name, import.meta.url));

async function waitForServer(url, timeoutMs = 20_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Server not ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function activeSummary(page) {
  return page.evaluate(() => ({
    isBody: document.activeElement === document.body,
    tag: document.activeElement?.tagName ?? null,
    text: document.activeElement?.textContent?.trim() ?? null,
  }));
}

let server;
if (!process.env.LASTCOPY_TEST_URL) {
  const viteBin = fileURLToPath(new URL('../../node_modules/vite/bin/vite.js', import.meta.url));
  server = spawn(process.execPath, [viteBin, '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    stdio: 'ignore',
  });
  await waitForServer(origin);
}

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on('pageerror', (err) => console.error('PAGEERROR:', err));
  await page.goto(origin, { waitUntil: 'load' });

  // Prepare Cedar Street demo and export a case file + release ZIP for this build.
  await page.getByRole('button', { name: 'Open Cedar Street demo', exact: true }).click();
  for (const name of ['Review field mapping', 'Confirm mappings', 'Confirm case scope and dates', 'Confirm printed scope']) {
    await page.getByRole('button', { name, exact: true }).click();
  }
  await page.getByText('Confirm reviewed lines together', { exact: true }).click();
  await page.getByRole('button', { name: 'Confirm all 19 pending lines', exact: true }).click();
  await page.getByRole('button', { name: 'Prepare comparison', exact: true }).click();
  await page.getByRole('heading', { name: 'Reconciliation', exact: true }).waitFor();

  const [caseDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download case file', exact: true }).click(),
  ]);
  const caseBuffer = await readFile(await caseDownload.path());

  await page.getByRole('button', { name: /^Release · /u }).click();
  const [zipDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download release ZIP', exact: true }).click(),
  ]);
  const zipBuffer = await readFile(await zipDownload.path());

  // 1. Verify -> Integrity passed (via bundled release if available, else via exported ZIP)
  await page.getByRole('button', { name: 'Verify release', exact: true }).click();
  const loadBundled = page.getByRole('button', { name: 'Load Cedar Street release', exact: true });
  if (await loadBundled.isVisible()) {
    await page.getByText(/generates a fresh release in memory/iu).waitFor();
    await loadBundled.click();
  } else {
    await page.getByLabel('Choose release files').setInputFiles({ name: 'cedar-street.lastcopy-release.zip', mimeType: 'application/zip', buffer: zipBuffer });
    await page.getByRole('button', { name: 'Check integrity', exact: true }).click();
  }
  await page.getByRole('heading', { name: /Integrity passed/u }).waitFor();
  await page.getByText(/Replay with the original files confirms the label and regenerates the printables/iu).waitFor();
  let focus = await activeSummary(page);
  assert.equal(focus.isBody, false, 'Focus dropped to body after Integrity passed');
  assert.equal(focus.tag, 'H2');
  assert.match(focus.text ?? '', /Integrity passed/u);

  // 2. Verify -> Use Cedar Street originals -> Replay release
  await page.getByRole('button', { name: 'Use Cedar Street originals', exact: true }).click();
  await page.getByRole('button', { name: 'Replay release', exact: true }).click();
  await page.getByRole('heading', { name: /Replay matched/u }).waitFor();
  focus = await activeSummary(page);
  assert.equal(focus.isBody, false, 'Focus dropped to body after Replay release');
  assert.equal(focus.tag, 'H3');
  assert.match(focus.text ?? '', /Replay matched/u);

  // 3. Open -> Choose case file
  await page.getByRole('button', { name: 'Open saved case', exact: true }).click();
  await page.getByLabel('Choose case file').waitFor();
  await page.getByLabel('Choose case file').setInputFiles({ name: 'cedar-street.lastcopy-case.json', mimeType: 'application/json', buffer: caseBuffer });
  const alert = page.locator('[role="alert"]');
  await Promise.race([
    page.getByRole('heading', { name: 'Reopened archive case', exact: true }).waitFor(),
    alert.waitFor().then(async () => { throw new Error('Open case alert: ' + await alert.textContent()); }),
  ]);
  focus = await activeSummary(page);
  assert.equal(focus.isBody, false, 'Focus dropped to body after opening a case file');
  assert.equal(focus.tag, 'H1');
  assert.equal(focus.text, 'Reopened archive case');

  // 4. ReopenedCase -> Reattach originals
  const standalone = page.locator('main.standalone');
  await standalone.getByLabel('Choose catalogue table', { exact: true }).setInputFiles(fixture('profile-a/TOOLS.DBF'));
  await standalone.getByLabel('Choose catalogue memo', { exact: true }).setInputFiles(fixture('profile-a/TOOLS.DBT'));
  await standalone.getByLabel('Choose loan table', { exact: true }).setInputFiles(fixture('profile-a/LOANS.DBF'));
  await standalone.getByLabel('Choose loan memo', { exact: true }).setInputFiles(fixture('profile-a/LOANS.DBT'));
  await standalone.getByLabel('Choose control report', { exact: true }).setInputFiles(fixture('report/cedar-street-loans-2026-04-18.pdf'));
  await page.getByRole('button', { name: 'Reattach originals', exact: true }).click();
  await page.getByRole('heading', { name: 'Reconciliation', exact: true }).waitFor();
  focus = await activeSummary(page);
  assert.equal(focus.isBody, false, 'Focus dropped to body after Reattach originals');
  assert.equal(focus.tag, 'H2');
  assert.equal(focus.text, 'Reconciliation');

  // 5. ReopenedCase -> Choose another case
  await page.getByRole('button', { name: 'Choose another case', exact: true }).click();
  await page.getByRole('heading', { name: 'Open a case', exact: true }).waitFor();
  focus = await activeSummary(page);
  assert.equal(focus.isBody, false, 'Focus dropped to body after Choose another case');
  assert.equal(focus.tag, 'H1');
  assert.equal(focus.text, 'Open a case');

  console.log('verify-focus: all 5 focus transitions passed.');
} finally {
  await browser.close();
  server?.kill();
}
