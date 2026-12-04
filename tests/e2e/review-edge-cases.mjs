import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium, firefox } from 'playwright';
import { boot, prepare, reviewGolden } from './release.mjs';

const engine = process.argv[2] ?? 'chromium';
assert.ok(['chromium', 'firefox'].includes(engine));
const browser = await (engine === 'chromium' ? chromium : firefox).launch();
const oldLoans = new URL('../../fixtures/golden/cedar-street/profile-a/LOANS.DBF', import.meta.url);
const click = (page, name) => page.getByRole('button', { name, exact: true }).click();
const summary = (page) => page.getByRole('region', { name: 'Reconciliation summary' });
const issue = (page, id) => page.getByRole('complementary', { name: 'Review issues' })
  .getByRole('button', { name: new RegExp('^' + id + '\\b') });

async function replaceLoanField(page, ordinal, field, before, after) {
  const bytes = await readFile(oldLoans);
  let offset = bytes.readUInt16LE(8) + (ordinal - 1) * bytes.readUInt16LE(10) + 1;
  for (let descriptor = 32; bytes[descriptor] !== 0x0d; descriptor += 32) {
    const label = bytes.toString('ascii', descriptor, descriptor + 11).replace(/\0.*$/u, '');
    const length = bytes[descriptor + 16];
    if (label === field) {
      assert.equal(bytes.toString('ascii', offset, offset + length).trim(), before);
      assert.equal(before.length, after.length);
      bytes.write(after, offset, after.length, 'ascii');
      const navigation = page.getByRole('navigation', { name: 'Case setup' });
      await navigation.getByRole('button', { name: /Archive sources/u }).click();
      await page.locator('.case-workspace:visible').getByLabel('Choose loan DBF', { exact: true }).setInputFiles({
        name: 'LOANS.DBF', mimeType: 'application/octet-stream', buffer: bytes,
      });
      await click(page, 'Read archive');
      await click(page, 'Review field mapping');
      await click(page, 'Confirm mappings');
      await click(page, 'Prepare comparison');
      return;
    }
    offset += length;
  }
  throw new Error('Fixture field not found: ' + field);
}

const cases = [
  ['Source-only review can print its sample', async (page) => {
    await prepare(page);
    const navigation = page.getByRole('navigation', { name: 'Case setup' });
    await navigation.getByRole('button', { name: /Control report/u }).click();
    await page.getByRole('checkbox', { name: 'Prepare a source-only case' }).check();
    await click(page, 'Prepare comparison');
    await summary(page).getByText('Source-only', { exact: true }).waitFor();
    await click(page, 'Print verification sheet');
    const sheet = page.getByRole('dialog', { name: 'Shelf-check verification sheet' });
    await sheet.getByRole('table', { name: 'Rows selected for verification' }).waitFor();
    assert.match(await sheet.innerText(), /L-1020/u);
  }],
  ['Print sheet during unresolved review', async (page) => {
    await prepare(page);
    assert.equal(await summary(page).getByRole('button', { name: 'Print verification sheet' }).count(), 1,
      'The sheet action must be available while the printed control differs.');
    await click(page, 'Print verification sheet');
    const sheet = page.getByRole('dialog', { name: 'Shelf-check verification sheet' });
    await sheet.getByRole('table', { name: 'Rows selected for verification' }).waitFor();
    assert.match(await sheet.innerText(), /L-1020/u);
    await page.keyboard.press('Escape');
    assert.ok(await summary(page).getByRole('button', { name: 'Print verification sheet' }).evaluate((element) => element === document.activeElement));
  }],
  ['New row in a stale duplicate group', async (page) => {
    await prepare(page);
    await reviewGolden(page);
    await replaceLoanField(page, 22, 'LOANNO', 'L-1022', 'L-1018');
    await issue(page, 'L-1018').filter({ hasText: 'Stale' }).click();
    const record = page.getByRole('region', { name: 'Record inspection' });
    for (const row of [18, 19, 22]) {
      assert.equal(await record.getByLabel('Loan R' + row + ' outcome').inputValue(), 'hold');
    }
    await record.getByLabel('Rationale', { exact: true }).fill('The archive now has three physical rows under the same loan ID.');
    await record.getByLabel('Next action', { exact: true }).fill('Compare all three physical records with the printed line.');
    await click(page, 'Preview decision');
    await click(page, 'Commit decision');
    await issue(page, 'L-1018').filter({ hasText: 'Held' }).waitFor();
  }],
  ['Stale hold guidance stays out of the current summary', async (page) => {
    await prepare(page);
    await reviewGolden(page);
    await replaceLoanField(page, 20, 'TOOLNO', 'T-099', 'T-097');
    await summary(page).getByText('✓ Report rows matched 18 of 18', { exact: true }).waitFor();
    const contents = await summary(page).innerText();
    assert.match(contents, /L-1020.*T-097/su);
    assert.doesNotMatch(contents, /Shelf check T-099/u);
    assert.match(contents, /Recheck the changed evidence/u);
    await click(page, 'Inspect L-1020');
    const prior = page.getByRole('region', { name: 'Record inspection' }).locator('.prior-decision');
    assert.match(await prior.innerText(), /Previous next action.*Shelf check T-099/su);
  }],
];

try {
  const outcomes = await Promise.allSettled(cases.map(async ([name, run]) => {
    const context = await browser.newContext({ acceptDownloads: true });
    try {
      const { page, network, errors } = await boot(context);
      await run(page);
      assert.deepEqual(network, []);
      assert.deepEqual(errors, []);
      console.log('PASS ' + name);
      return name;
    } finally { await context.close(); }
  }));
  const failed = outcomes.flatMap((outcome, index) => outcome.status === 'rejected'
    ? [cases[index][0] + ': ' + outcome.reason.message] : []);
  assert.deepEqual(failed, []);
  const receipt = { engine, version: browser.version(), platform: process.platform, checks: outcomes.map(({ value }) => value) };
  await writeFile(new URL('../../test-results/lc-07/review-edges-' + engine + '.json', import.meta.url), JSON.stringify(receipt, null, 2) + '\n');
} finally { await browser.close(); }
