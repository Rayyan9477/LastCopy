import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import axe from 'axe-core';
import { chromium, firefox } from 'playwright';
import { assertGolden, assertReplayReceipt, boot, downloaded, origin, release, verifyReplay } from './release.mjs';

const engine = process.argv[2] ?? 'chromium';
assert.ok(['chromium', 'firefox'].includes(engine));
const browser = await (engine === 'chromium' ? chromium : firefox).launch();
const results = new URL('../../test-results/lc-07/', import.meta.url);
const route = new URL(origin);
route.searchParams.set('demo', 'reviewed');
const reference = JSON.parse(await readFile(new URL('../../test-results/lc-05/reference.json', import.meta.url), 'utf8'));
const click = (page, name) => page.getByRole('button', { name, exact: true }).click();
const caseFile = async (page) => JSON.parse((await downloaded(page, 'Download case file')).buffer.toString('utf8'));
try {
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1060 } });
  const local = await boot(context);
  const draft = local.page.getByLabel('Reviewer name or initials');
  await draft.fill('Independent local draft');
  const action = local.page.getByRole('button', { name: 'Open reviewed Cedar Street', exact: true });
  await action.focus();
  await local.page.keyboard.press('Enter');
  const heading = local.page.getByRole('heading', { name: 'Cedar Street reviewed example' });
  await heading.waitFor();
  await local.page.getByRole('region', { name: 'Reconciliation summary' }).waitFor();
  assert.equal(await heading.evaluate((node) => document.activeElement === node), true);
  await assertGolden(local.page);
  const first = await caseFile(local.page);

  const direct = await boot(context, route.href);
  const directHeading = direct.page.getByRole('heading', { name: 'Cedar Street reviewed example' });
  await direct.page.getByRole('region', { name: 'Reconciliation summary' }).waitFor();
  assert.equal(await directHeading.evaluate((node) => document.activeElement === node), true);
  await assertGolden(direct.page);
  await direct.page.getByText(/The printed report omits this loan/u).waitFor();
  const second = await caseFile(direct.page);
  assert.notEqual(first.caseId, second.caseId);
  assert.equal(first.basis.basisDigest, reference.basisDigest);
  assert.equal(second.decisionSetDigest, reference.decisionSetDigest);
  const generated = await release(direct.page);
  assert.equal(generated.manifest.app.build, reference.app.build);
  assert.equal(generated.manifest.businessDigest, reference.businessDigest);
  const bundled = await boot(context);
  await click(bundled.page, 'Verify release');
  await click(bundled.page, 'Load Cedar Street release');
  await bundled.page.getByRole('heading', { name: '✓ Integrity passed' }).waitFor();
  await click(bundled.page, 'Use Cedar Street originals');
  await bundled.page.getByRole('heading', { name: '✓ Replay matched' }).waitFor();
  await assertReplayReceipt(bundled.page, generated);
  await verifyReplay(direct.page, generated, 1);
  await click(direct.page, 'Proof');
  await direct.page.getByRole('heading', { name: 'Release replay and network activity' }).waitFor();
  const measured = JSON.parse(await readFile(new URL('../../docs/proof/measured.json', import.meta.url), 'utf8'));
  assert.equal(await direct.page.locator('[data-build]').getAttribute('data-build'), measured.build);
  await direct.page.getByText('Both browsers downloaded byte-identical replay receipts.', { exact: false }).waitFor();
  await direct.page.getByText(measured.browsers[0].receiptSha256, { exact: true }).waitFor();

  await click(local.page, 'Switch to local case');
  assert.equal(await draft.inputValue(), 'Independent local draft');
  const mobile = await boot(context, route.href);
  await mobile.page.setViewportSize({ width: 390, height: 800 });
  await mobile.page.getByRole('region', { name: 'Reconciliation summary' }).waitFor();
  assert.ok(await mobile.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await mobile.page.evaluate(axe.source);
  assert.deepEqual((await mobile.page.evaluate(async () => window.axe.run())).violations.map(({ id }) => id), []);
  await click(mobile.page, 'Start a fresh Cedar Street review');
  await mobile.page.getByRole('heading', { name: 'Cedar Street Tool Library' }).waitFor();
  const workspace = mobile.page.locator('.case-workspace:visible');
  await workspace.getByRole('button', { name: 'Review field mapping', exact: true }).click();
  for (const name of ['Confirm mappings', 'Confirm case scope and dates', 'Confirm printed scope']) {
    await workspace.getByRole('button', { name, exact: true }).click();
  }
  await mobile.page.getByText('Confirm reviewed lines together', { exact: true }).click();
  await click(mobile.page, 'Confirm all 19 pending lines');
  await click(mobile.page, 'Prepare comparison');
  await mobile.page.getByRole('region', { name: 'Reconciliation summary' }).getByText(/16 accepted · 3 historical/u).waitFor();
  for (const page of [local, direct, mobile, bundled]) {
    assert.deepEqual(page.network, []);
    assert.deepEqual(page.errors, []);
  }
  const receipt = { engine, version: browser.version(), platform: process.platform, build: reference.app.build,
    matched: 18, held: 'L-1020', nextAction: 'Shelf check T-099.', replayed: true, bundledReleaseReplay: true, distinctCases: true,
    preservesLocalDraft: true, freshStartsAt: 16, mobileWidth: 390, axeViolations: 0, requestsAfterLoad: 0 };
  await writeFile(new URL('reviewed-demo-' + engine + '.json', results), JSON.stringify(receipt, null, 2) + '\n');
  console.log(receipt);
} finally { await browser.close(); }
