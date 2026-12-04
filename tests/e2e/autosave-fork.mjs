import assert from 'node:assert/strict';
import { chromium, firefox } from 'playwright';
import { assertGolden, attachCase, boot, decide, downloaded, prepare, reviewGolden } from './release.mjs';

const kind = process.argv[2] ?? 'chromium';
assert.ok(kind === 'chromium' || kind === 'firefox', 'Expected chromium or firefox.');
const browser = await (kind === 'chromium' ? chromium : firefox).launch();
const nextAction = 'Shelf check T-099.';
const browserNote = 'The browser review requests a check with the evening custodian.';
const portableNote = 'The portable review requests a check with the weekend custodian.';
const button = (page, name) => page.getByRole('button', { name, exact: true });
const autosave = (page) => page.getByRole('checkbox', { name: 'Autosave to this browser' });
const caseDoc = (file) => JSON.parse(new TextDecoder().decode(file.buffer));

async function openBrowserCopy(page, caseId) {
  await button(page, 'Open saved case').click();
  await page.getByRole('listitem').filter({ has: page.getByText(caseId, { exact: true }) })
    .getByRole('button', { name: /Open saved revision/u }).click();
  await button(page, 'Use Cedar Street originals').click();
  await assertGolden(page);
  return caseDoc(await downloaded(page, 'Download case file'));
}

try {
  const home = await browser.newContext({ acceptDownloads: true });
  const other = await browser.newContext({ acceptDownloads: true });
  const initial = await boot(home);
  const remote = await boot(other);
  await prepare(initial.page);
  await reviewGolden(initial.page);
  const common = await downloaded(initial.page, 'Download case file');

  await button(initial.page, 'Proof').click();
  await button(initial.page, 'Return to Cedar Street demo').click();
  await initial.page.getByRole('checkbox', { name: 'Autosave to this browser', checked: true }).waitFor();
  await decide(initial.page, 'L-1020', [], browserNote, nextAction);
  const browserHead = caseDoc(await downloaded(initial.page, 'Download case file'));
  await attachCase(remote.page, common);
  await decide(remote.page, 'L-1020', [], 'Record the portable custodian’s assignment.', nextAction);
  await decide(remote.page, 'L-1020', [], portableNote, nextAction);
  const fork = await downloaded(remote.page, 'Download case file');
  const portableHead = caseDoc(fork);
  assert.equal(portableHead.caseId, browserHead.caseId);
  assert.ok(portableHead.revision > browserHead.revision);
  assert.notEqual(portableHead.caseDigest, browserHead.caseDigest);

  await initial.page.close();
  const collision = await boot(home);
  await attachCase(collision.page, fork);
  assert.equal(await autosave(collision.page).isDisabled(), true);
  assert.equal(await autosave(collision.page).isChecked(), false);
  await collision.page.getByRole('alert').filter({ hasText: /different saved revision.*separate case/u }).waitFor();

  await button(collision.page, 'Choose another case').click();
  await openBrowserCopy(collision.page, browserHead.caseId).then(({ caseDigest }) => assert.equal(caseDigest, browserHead.caseDigest));
  await button(collision.page, 'Choose another case').click();
  await collision.page.getByRole('checkbox', { name: 'Open as a separate case' }).check();
  await collision.page.getByLabel('Choose case file').setInputFiles(fork);
  await button(collision.page, 'Use Cedar Street originals').click();
  await assertGolden(collision.page);
  await autosave(collision.page).check();
  const separate = caseDoc(await downloaded(collision.page, 'Download case file'));
  assert.notEqual(separate.caseId, browserHead.caseId);
  assert.equal(separate.revision, 1);
  assert.equal(separate.ancestors, undefined);
  assert.equal(separate.decisionSetDigest, portableHead.decisionSetDigest);
  assert.deepEqual(separate.journal, portableHead.journal);
  assert.deepEqual(separate.basis, portableHead.basis);
  assert.deepEqual(separate.excerpts, portableHead.excerpts);

  await button(collision.page, 'Choose another case').click();
  const restoredCopy = await openBrowserCopy(collision.page, separate.caseId);
  assert.equal(restoredCopy.caseDigest, separate.caseDigest);
  await button(collision.page, 'Choose another case').click();
  const restoredOriginal = await openBrowserCopy(collision.page, browserHead.caseId);
  assert.equal(restoredOriginal.caseDigest, browserHead.caseDigest);

  for (const observed of [initial, remote, collision]) {
    assert.deepEqual(observed.network, []);
    assert.deepEqual(observed.errors, []);
  }
  console.log(kind + ' ' + browser.version() + ' kept both divergent reviews and reopened them by separate case IDs.');
} finally { await browser.close(); }
