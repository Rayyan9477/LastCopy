import assert from 'node:assert/strict';
import { chromium, firefox } from 'playwright';
import { assertGolden, attachCase, boot, decide, downloaded, prepare, reviewGolden } from './release.mjs';

const engine = process.argv[2] ?? 'chromium';
assert.ok(engine === 'chromium' || engine === 'firefox', 'Expected chromium or firefox.');
const browser = await (engine === 'chromium' ? chromium : firefox).launch();
const button = (page, name) => page.getByRole('button', { name, exact: true });
const autosave = (page) => page.getByRole('checkbox', { name: 'Autosave to this browser' });
const capture = (file) => JSON.parse(file.buffer.toString('utf8'));

try {
  const home = await browser.newContext({ acceptDownloads: true });
  const other = await browser.newContext({ acceptDownloads: true });
  const first = await boot(home);
  const remote = await boot(other);
  await prepare(first.page);
  await reviewGolden(first.page);
  const original = await downloaded(first.page, 'Download case file');
  const originalHead = capture(original);
  await first.page.close();

  await attachCase(remote.page, original);
  await decide(remote.page, 'L-1020', [], 'Call the Saturday custodian.', 'Shelf check T-099.');
  await decide(remote.page, 'L-1020', [], 'Ask the evening custodian to follow up.', 'Shelf check T-099.');
  const portable = await downloaded(remote.page, 'Download case file');
  const continuation = capture(portable);
  assert.equal(continuation.caseId, originalHead.caseId);
  assert.equal(continuation.revision, originalHead.revision + 2);

  const local = await boot(home);
  await attachCase(local.page, portable);
  assert.equal(await autosave(local.page).isDisabled(), false, 'A portable continuation must be editable.');
  assert.equal(await autosave(local.page).isChecked(), false, 'The user opts in to the browser write.');
  const competing = await boot(home);
  await attachCase(competing.page, portable);
  assert.equal(await autosave(competing.page).isDisabled(), true, 'Only one tab may edit the case.');
  await competing.page.getByRole('status').filter({ hasText: /This tab is read-only/u }).waitFor();
  await competing.page.close();
  await decide(local.page, 'L-1020', [], 'Check the locked cabinet and preserve the loan hold.', 'Shelf check T-099.');
  await decide(local.page, 'L-1020', [], 'The weekend custodian will check the locked cabinet.', 'Shelf check T-099.');
  await autosave(local.page).check();
  const latest = capture(await downloaded(local.page, 'Download case file'));
  assert.equal(latest.revision, continuation.revision + 2);
  assert.ok(latest.ancestors.includes(originalHead.caseDigest));
  assert.ok(latest.ancestors.includes(continuation.caseDigest));

  await local.page.evaluate(async () => {
    await new Promise((resolve, reject) => {
      const open = indexedDB.open('lastcopy-case-v1');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('cases', 'readwrite');
        tx.objectStore('cases').put({ id: 'malformed-case-summary', revision: 1 });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  });
  await button(local.page, 'Choose another case').click();
  assert.equal(await local.page.getByText('malformed-case-summary', { exact: true }).count(), 0);
  const stored = local.page.getByRole('listitem').filter({ has: local.page.getByText(latest.caseId, { exact: true }) });
  await stored.getByRole('button', { name: new RegExp('Open saved revision ' + latest.revision + ' ·', 'u') }).click();
  await button(local.page, 'Use Cedar Street originals').click();
  await assertGolden(local.page);
  assert.deepEqual(capture(await downloaded(local.page, 'Download case file')), latest);

  await button(local.page, 'Choose another case').click();
  await attachCase(local.page, original);
  assert.equal(await autosave(local.page).isDisabled(), true, 'An older portable copy must not overwrite its descendants.');
  await local.page.getByRole('alert').filter({ hasText: /different saved revision.*separate case/u }).waitFor();
  for (const observed of [first, remote, local, competing]) {
    assert.deepEqual(observed.errors, []);
    assert.deepEqual(observed.network, []);
  }
  console.log(engine + ' ' + browser.version() + ': portable descendants and later unsaved edits persisted, older copies stayed read-only, and L-1020 remained held.');
} finally { await browser.close(); }
