import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import axe from 'axe-core';
import { chromium } from 'playwright';
import { boot, origin } from './release.mjs';

const results = new URL('../../test-results/lc-06/', import.meta.url);
await mkdir(results, { recursive: true });
const scans = [];
const serious = (violation) => violation.impact === 'serious' || violation.impact === 'critical';
async function audit(page, name) {
  await page.evaluate(axe.source);
  const report = await page.evaluate(async () => window.axe.run());
  const findings = report.violations.map(({ id, impact, nodes }) => ({
    id, impact, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
  }));
  scans.push({ name, findings });
  if (findings.some(serious)) console.error(name, JSON.stringify(findings.filter(serious)));
}
const exact = (root, name) => root.getByRole('button', { name, exact: true });
const panel = (page) => page.getByRole('region', { name: 'Record inspection' });
const summary = (page) => page.getByRole('region', { name: 'Reconciliation summary' });
const issue = (page, subject) => page.getByRole('complementary', { name: 'Review issues' })
  .getByRole('button', { name: new RegExp(subject) });

async function focusByTab(page, locator) {
  await locator.waitFor({ state: 'visible' });
  for (let n = 0; n < 180; n++) {
    if (await locator.evaluate((node) => node === document.activeElement)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error('Tab did not reach ' + locator.toString());
}
async function keyAction(page, locator, key = 'Enter') {
  await focusByTab(page, locator);
  await page.keyboard.press(key);
}
const keyButton = (page, name) => keyAction(page, exact(page, name));
async function keyText(page, locator, text) {
  await focusByTab(page, locator);
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(text);
}
async function keySelect(page, locator, value) {
  const option = await locator.evaluate((select, wanted) => Array.from(select.options).findIndex((option) => option.value === wanted), value);
  assert.ok(option >= 0);
  await focusByTab(page, locator);
  await page.keyboard.press('Home');
  for (let index = 0; index < option; index++) await page.keyboard.press('ArrowDown');
  assert.equal(await locator.inputValue(), value);
}
async function keyFile(page, locator, file) {
  await focusByTab(page, locator);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
  await chooser.setFiles(file);
}
async function downloadByKey(page, label) {
  const [download] = await Promise.all([page.waitForEvent('download'), keyButton(page, label)]);
  return await download.path();
}
async function previewDecision(page, subject, choices, explanation, nextAction, verifyPreview = false) {
  await keyAction(page, issue(page, subject));
  for (const [label, value] of choices) await keySelect(page, panel(page).getByLabel(label + ' outcome'), value);
  await keyText(page, panel(page).getByLabel('Rationale'), explanation);
  if (nextAction) await keyText(page, panel(page).getByLabel('Next action'), nextAction);
  await keyAction(page, exact(panel(page), 'Preview decision'));
  await page.getByRole('heading', { name: 'Decision preview' }).waitFor();
  if (verifyPreview) await audit(page, 'decision preview');
  await page.keyboard.press('Control+Enter');
  await page.getByText('Decision committed.', { exact: true }).waitFor();
}
async function checkReflow(page) {
  const bounds = await page.evaluate(() => ({ width: innerWidth, all: document.documentElement.scrollWidth, dpr: devicePixelRatio }));
  assert.ok(bounds.width >= 380 && bounds.all <= bounds.width, JSON.stringify(bounds));
  const tabs = page.getByRole('tablist', { name: 'Review panes' });
  await tabs.waitFor();
  await focusByTab(page, tabs.getByRole('tab', { selected: true }));
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowRight');
  await panel(page).waitFor();
  await page.keyboard.press('ArrowRight');
  await page.getByRole('complementary', { name: 'Printed evidence' }).waitFor();
  assert.equal(await panel(page).count(), 0);
  await focusByTab(page, exact(summary(page), 'Print verification sheet'));
  return bounds;
}

const extension = new URL('zoom-extension/', results);
await mkdir(extension, { recursive: true });
await writeFile(new URL('manifest.json', extension), JSON.stringify({
  manifest_version: 3, name: 'Last Copy local zoom test', version: '1.0.0', permissions: ['tabs'],
  background: { service_worker: 'background.js' },
}));
await writeFile(new URL('background.js', extension), 'chrome.runtime.onInstalled.addListener(() => {});\n');
const context = await chromium.launchPersistentContext('', {
  headless: true, channel: 'chromium', viewport: null, acceptDownloads: true,
  args: ['--window-size=1280,960', '--disable-extensions-except=' + fileURLToPath(extension), '--load-extension=' + fileURLToPath(extension)],
});
let build;
let zoom;
try {
  const observed = await boot(context);
  const { page } = observed;
  await keyButton(page, 'Proof');
  build = await page.locator('[data-build]').getAttribute('data-build');
  await audit(page, 'proof');
  await keyButton(page, 'Run the Cedar Street demo');
  await exact(page, 'Try a slow read').waitFor();
  await audit(page, 'archive setup');
  await keyButton(page, 'Try a slow read');
  await page.getByLabel('Archive read progress').waitFor();
  await keyButton(page, 'Cancel reading');
  await page.getByRole('status').filter({ hasText: /Nothing from this attempt was kept/u }).waitFor();
  assert.ok(await exact(page, 'Review field mapping').isDisabled());
  await keyButton(page, 'Read archive');
  await keyButton(page, 'Review field mapping');
  await audit(page, 'field mapping');
  await keyButton(page, 'Confirm mappings');
  await keyButton(page, 'Confirm case scope and dates');
  await keyButton(page, 'Confirm printed scope');
  await keyAction(page, page.getByText('Confirm reviewed lines together', { exact: true }));
  await keyButton(page, 'Confirm all 19 pending lines');
  await audit(page, 'control report');
  await keyButton(page, 'Prepare comparison');
  await summary(page).getByText(/16 accepted · 3 historical/u).waitFor();
  await audit(page, 'review');
  const height = (await summary(page).boundingBox()).height;
  await focusByTab(page, issue(page, 'L-1020'));
  await page.keyboard.press('j');
  assert.notEqual(await issue(page, 'L-1020').getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('k');
  assert.equal(await issue(page, 'L-1020').getAttribute('aria-pressed'), 'true');
  await page.keyboard.press('Enter');
  await page.keyboard.press('e');
  await panel(page).locator('details.raw-row[open]').waitFor();
  await page.keyboard.press('Escape');
  assert.ok(await issue(page, 'L-1020').evaluate((el) => el === document.activeElement));
  await previewDecision(page, 'L-1017', [['Loan R17', 'accept-open']], 'Confirm the live alias T-007.', undefined, true);
  assert.match(await summary(page).innerText(), /17 accepted/u);
  assert.equal((await summary(page).boundingBox()).height, height, 'First commit must keep the summary height.');
  assert.ok(await page.locator('.issue-list [aria-pressed="true"]').evaluate((el) => el === document.activeElement));
  await previewDecision(page, 'L-1018', [['Loan R18', 'accept-open'], ['Loan R19', 'exclude']], 'The printed date and code match R18.');
  await previewDecision(page, 'L-1021', [['Loan R21', 'exclude']], 'The deletion flag and matching L-1005 support exclusion.');
  await keyAction(page, page.getByText('Exclusion policy', { exact: true }));
  await keyText(page, page.getByLabel('Policy rationale'), 'Exclude unreferenced deleted catalogue items.');
  await keyButton(page, 'Preview exclusion policy');
  await page.getByRole('heading', { name: 'Decision preview' }).waitFor();
  await page.keyboard.press('Control+Enter');
  await page.getByText('Decision committed.', { exact: true }).waitFor();
  await previewDecision(page, 'L-1020', [], 'Item record deleted; tool location unknown.', 'Shelf check T-099.');
  await previewDecision(page, 'T-099', [], 'Item record deleted; tool location unknown.', 'Shelf check T-099.');
  await summary(page).getByText(/18 = 18 · 1 held/u).waitFor();
  assert.match(await summary(page).innerText(), /L-1020 · T-099 remains held\. Shelf check T-099\./u);
  await keyAction(page, issue(page, 'L-1020'));
  assert.match(await panel(page).innerText(), /Shelf check T-099\./u);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: fileURLToPath(new URL('review.png', results)) });
  await keyButton(page, 'Print verification sheet');
  const sheet = page.getByRole('dialog', { name: 'Shelf-check verification sheet' });
  await sheet.getByRole('row', { name: /L-1020/u }).waitFor();
  await audit(page, 'verification sheet');
  const sheetPdf = await page.pdf({ format: 'A4', printBackground: true });
  assert.ok(sheetPdf.length > 1000);
  await writeFile(new URL('verification-preview.pdf', results), sheetPdf);
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'hidden' });
  assert.ok(await exact(page, 'Print verification sheet').evaluate((el) => el === document.activeElement));
  // Set real per-tab zoom on this disposable Chromium profile.
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const baselineWidth = await page.evaluate(() => innerWidth);
  await worker.evaluate(async (address) => {
    const tabs = await chrome.tabs.query({});
    const target = tabs.find((tab) => tab.url === address);
    if (target?.id === undefined) throw new Error('Zoom test tab missing.');
    await chrome.tabs.setZoom(target.id, 2);
  }, origin);
  await page.waitForFunction(() => devicePixelRatio >= 1.9 && innerWidth <= 650);
  zoom = { baselineWidth, ...await checkReflow(page) };
  assert.ok(baselineWidth >= 1200 && Math.abs(baselineWidth / 2 - zoom.width) < 8, JSON.stringify(zoom));
  await audit(page, 'review at 200% zoom');
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await audit(page, 'review with forced colors and reduced motion');
  await page.emulateMedia({ forcedColors: null, reducedMotion: null });
  await page.screenshot({ path: fileURLToPath(new URL('zoom.png', results)) });
  await worker.evaluate(async (address) => {
    const target = (await chrome.tabs.query({})).find((tab) => tab.url === address);
    await chrome.tabs.setZoom(target.id, 1);
  }, origin);
  await page.waitForFunction(() => devicePixelRatio < 1.9);
  await keyButton(page, 'Release · Reviewed with holds');
  await page.getByText('Current release · row-keyed · matched').waitFor();
  await audit(page, 'release');
  const caseFile = await downloadByKey(page, 'Download case file');
  const zip = await downloadByKey(page, 'Download release ZIP');
  await keyButton(page, 'Open saved case');
  await keyFile(page, page.getByLabel('Choose case file'), caseFile);
  await keyButton(page, 'Use Cedar Street originals');
  await summary(page).getByText(/18 accepted · 3 historical · 2 excluded · 1 held/u).waitFor();
  await keyButton(page, 'Verify release');
  await keyFile(page, page.getByLabel('Choose release files'), zip);
  await keyButton(page, 'Check integrity');
  await page.getByRole('heading', { name: '✓ Integrity passed' }).waitFor();
  await audit(page, 'verify integrity');
  await keyButton(page, 'Use Cedar Street originals');
  await page.getByRole('heading', { name: '✓ Replay matched' }).waitFor();
  assert.match(await page.getByRole('region', { name: 'Replay result' }).innerText(), /L-1020 held/u);
  await audit(page, 'verify replay');
  const receipt = await downloadByKey(page, 'Download replay receipt');
  assert.deepEqual(JSON.parse(await readFile(receipt, 'utf8')).heldLoans, [
    { key: 'loans:20', loanId: 'L-1020', nextAction: 'Shelf check T-099.' },
  ]);
  assert.deepEqual(observed.errors, []);
  assert.deepEqual(observed.network, []);
  const findings = scans.flatMap(({ findings }) => findings);
  const report = { build, version: axe.version, surfaces: scans.length, serious: findings.filter(({ impact }) => impact === 'serious').length,
    critical: findings.filter(({ impact }) => impact === 'critical').length, keyboard: true, reflow: true, cancel: true, zoom, scans };
  await writeFile(new URL('accessibility.json', results), JSON.stringify(report, null, 2));
  assert.equal(findings.filter(serious).length, 0);
  console.log('Keyboard-only Cedar Street save, restore and replay passed with L-1020 held. ' + scans.length + ' axe scans, 0 serious/critical.');
  console.log('Real 200% zoom ' + zoom.baselineWidth + ' → ' + zoom.width + ' CSS px; no horizontal page overflow.');
} finally { await context.close(); }




