import assert from 'node:assert/strict';
import { chromium, firefox } from 'playwright';
import { assertGolden, boot, reviewGolden } from './release.mjs';

const engine = process.argv[2] ?? 'chromium';
assert.ok(engine === 'chromium' || engine === 'firefox');
const browser = await (engine === 'chromium' ? chromium : firefox).launch();
try {
  const context = await browser.newContext({ acceptDownloads: true });
  const { page, errors, network } = await boot(context);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const focused = (locator) => locator.evaluate((element) => document.activeElement === element);
  const activate = (name) => button(name).press('Enter');

  await activate('Open Cedar Street demo');
  const catalogue = page.locator('.source-card').filter({ has: page.getByRole('heading', { name: 'Catalogue', exact: true }) });
  await catalogue.getByText('Spot-check memo pairing', { exact: true }).press('Enter');
  await activate('Confirm catalogue memo pairing');
  const pairing = catalogue.locator('dd').filter({ hasText: 'Confirmed' });
  await pairing.waitFor();
  assert.ok(await focused(pairing), 'Memo confirmation must focus the result.');

  await activate('Review field mapping');
  await activate('Confirm mappings');
  await activate('Confirm case scope and dates');
  assert.ok(await focused(button('Case scope confirmed')), 'Case scope must retain keyboard focus.');
  await activate('Confirm printed scope');
  assert.ok(await focused(button('Report scope confirmed')), 'Printed scope must retain keyboard focus.');
  await page.getByText('Confirm reviewed lines together', { exact: true }).press('Enter');
  await activate('Confirm all 19 pending lines');
  const count = page.getByRole('status').filter({ hasText: '19 / 19 confirmed' });
  await count.waitFor();
  assert.ok(await focused(count), 'Bulk report confirmation must focus the count.');

  await activate('Prepare comparison');
  const autosave = page.getByRole('checkbox', { name: 'Autosave to this browser' });
  await autosave.press('Space');
  const erase = button('Delete browser copy');
  await page.locator('button:enabled').filter({ hasText: 'Delete browser copy' }).waitFor();
  assert.ok(await focused(autosave), 'Autosave must retain focus while it writes.');
  page.once('dialog', (dialog) => dialog.accept());
  await erase.press('Enter');
  await erase.waitFor({ state: 'detached' });
  assert.ok(await focused(autosave), 'Deleting the browser copy must return focus to autosave.');
  await reviewGolden(page);
  await assertGolden(page);
  const orphanMemo = page.getByRole('checkbox', { name: /Memo for Loan R20/u });
  assert.ok(await orphanMemo.isDisabled(), 'The unconfirmed memo must not be offered as a decision citation.');
  assert.deepEqual(errors, []);
  assert.deepEqual(network, []);
  console.log(engine + ' ' + browser.version() + ': all six actions retained focus, the unconfirmed memo stayed disabled, and L-1020 remained held.');
} finally {
  await browser.close();
}
