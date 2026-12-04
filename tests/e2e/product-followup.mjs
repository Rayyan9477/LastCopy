import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium, firefox } from 'playwright';
import { assertGolden, assertReplayReceipt, boot, downloaded, prepare, release, reviewGolden } from './release.mjs';

const name = process.argv[2] ?? 'chromium';
assert.ok(name === 'chromium' || name === 'firefox');
const browser = await (name === 'chromium' ? chromium : firefox).launch();
const fixture = new URL('../../fixtures/golden/cedar-street/', import.meta.url);
const report = new URL('report/cedar-street-loans-2026-04-18.pdf', fixture);
const replacement = Buffer.concat([await readFile(report), Buffer.from('\n% Identical transcription, replaced report bytes\n')]);
const reportChoice = { name: 'cedar-street-rescan.pdf', mimeType: 'application/pdf', buffer: replacement };
const reportHash = createHash('sha256').update(replacement).digest('hex');
const results = new URL('../../test-results/lc-07/', import.meta.url);
try {
  const context = await browser.newContext({ acceptDownloads: true });
  const { page, network, errors } = await boot(context);
  const button = (label) => page.getByRole('button', { name: label, exact: true });
  await prepare(page);
  await reviewGolden(page);
  const original = JSON.parse((await downloaded(page, 'Download case file')).buffer);
  await page.getByRole('navigation', { name: 'Case setup' }).getByRole('button', { name: /Control report/u }).click();
  await page.getByLabel('Attach report in review').setInputFiles(reportChoice);
  await page.getByText(reportChoice.name, { exact: true }).waitFor();
  await button('Confirm printed scope').click();
  await page.getByText('Confirm reviewed lines together', { exact: true }).click();
  await button('Confirm all 19 pending lines').click();
  await button('Prepare comparison').click();
  await assertGolden(page);

  const rescan = await downloaded(page, 'Download case file');
  const revised = JSON.parse(rescan.buffer);
  assert.deepEqual(revised.journal, original.journal);
  assert.equal(revised.decisionSetDigest, original.decisionSetDigest);
  assert.notEqual(revised.basis.basisDigest, original.basis.basisDigest);
  assert.equal(revised.basis.originals.find(({ role }) => role === 'report').sha256, reportHash);

  await button('Print verification sheet').click();
  const sheet = page.getByRole('dialog', { name: 'Shelf-check verification sheet' });
  const held = await sheet.getByRole('row', { name: /L-1020/u }).innerText();
  for (const label of ['Tile saw 7in', 'M-0020', 'Held row', 'Shelf check T-099.']) assert.ok(held.includes(label), label);
  await page.keyboard.press('Escape');
  await sheet.waitFor({ state: 'hidden' });

  const bundle = await release(page);
  const attach = async () => {
    const picker = page.locator('main.standalone:visible .original-picker');
    for (const [label, path] of [['catalogue table', 'TOOLS.DBF'], ['catalogue memo', 'TOOLS.DBT'],
      ['loan table', 'LOANS.DBF'], ['loan memo', 'LOANS.DBT']]) {
      await picker.getByLabel('Choose ' + label, { exact: true }).setInputFiles(fileURLToPath(new URL('profile-a/' + path, fixture)));
    }
    await picker.getByLabel('Choose control report', { exact: true }).setInputFiles(reportChoice);
  };
  await button('Open saved case').click();
  await page.getByLabel('Choose case file').setInputFiles(rescan);
  await page.getByRole('heading', { name: 'Reattach originals' }).waitFor();
  await attach();
  await button('Reattach originals').click();
  await assertGolden(page);
  assert.deepEqual((await release(page)).zip.buffer, bundle.zip.buffer);
  await button('Verify release').click();
  await page.getByLabel('Choose release files').setInputFiles(bundle.zip);
  await button('Check integrity').click();
  await page.getByRole('heading', { name: '✓ Integrity passed' }).waitFor();
  await attach();
  await button('Replay release').click();
  await page.getByRole('heading', { name: '✓ Replay matched' }).waitFor();
  const receipt = await assertReplayReceipt(page, bundle);
  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  await mkdir(results, { recursive: true });
  await writeFile(new URL('product-rescan-' + name + '.json', results), JSON.stringify({
    version: browser.version(), reportHash, build: bundle.manifest.app.build, accepted: 18, held: 'L-1020',
    sheet: held, receiptSha256: createHash('sha256').update(receipt).digest('hex'), requestsAfterLoad: network.length,
  }, null, 2) + '\n');
  console.log(name + ': equivalent report replacement, unchanged journal, shelf details, portable reopening and exact-source replay passed.');
} finally {
  await browser.close();
}
