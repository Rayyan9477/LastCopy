import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium, firefox } from 'playwright';
import { assertGolden, assertReplayReceipt, boot, downloaded, release, replayReceiptLabel, reviewGolden } from './release.mjs';

const project = new URL('../../', import.meta.url);
const source = (path) => fileURLToPath(new URL(path, project));
const report = 'report/cedar-street-loans-2026-04-18.pdf';
const cases = [
  { name: 'Original Visual FoxPro', root: 'fixtures/golden/cedar-street/', profile: 'profile-b', memo: 'FPT', missingReturn: 'Null flag', orphan: 'L-1020' },
  { name: 'Mirrored dBASE III', root: 'test-results/lc-07/mirror/', profile: 'profile-a', memo: 'DBT', missingReturn: 'Blank field', orphan: 'L-2020' },
];

const engineName = process.argv[2] ?? 'chromium';
assert.ok(engineName === 'chromium' || engineName === 'firefox', 'Use chromium or firefox.');
const browser = await (engineName === 'chromium' ? chromium : firefox).launch();
const receiptVersion = (engineName === 'chromium' ? 'Chromium' : 'Firefox') + ' ' + browser.version();
const results = new URL('test-results/lc-07/', project);
const savedName = 'cedar-street-profile-b.lastcopy-case.json';
const savedPath = new URL(savedName, results);
const receiptPath = (engine) => new URL('profile-b-' + engine + '.json', results);
const receipts = [];

async function reattachProfileB(page, replacementMemo) {
  const files = [
    ['catalogue table', source(cases[0].root + 'profile-b/TOOLS.DBF')],
    ['catalogue memo', replacementMemo ?? source(cases[0].root + 'profile-b/TOOLS.FPT')],
    ['loan table', source(cases[0].root + 'profile-b/LOANS.DBF')],
    ['loan memo', source(cases[0].root + 'profile-b/LOANS.FPT')],
    ['control report', source(cases[0].root + report)],
  ];
  for (const [role, file] of files) await page.locator('main.standalone:visible .original-picker').getByLabel('Choose ' + role, { exact: true }).setInputFiles(file);
}

async function finishProfileB(savedFile) {
  const context = await browser.newContext({ acceptDownloads: true });
  try {
    const { page, network, errors } = await boot(context);
    const click = (name) => page.getByRole('button', { name, exact: true }).click();
    await click('Open saved case');
    await page.getByLabel('Choose case file').setInputFiles(savedFile);
    await page.getByRole('heading', { name: 'Reattach originals' }).waitFor();
    await reattachProfileB(page);
    await click('Reattach originals');
    await assertGolden(page);
    assert.deepEqual((await downloaded(page, 'Download case file')).buffer, savedFile.buffer);

    const bundle = await release(page);
    const basis = JSON.parse(new TextDecoder().decode(bundle.files['basis.json']));
    const memoKinds = basis.originals.filter(({ role }) => role.endsWith('-memo')).map(({ memoKind }) => memoKind);
    assert.deepEqual(memoKinds, ['fpt', 'fpt']);
    const replays = [];
    await click('Verify release');
    await page.getByLabel('Choose release files').setInputFiles(bundle.zip);
    await click('Check integrity');
    await page.getByRole('heading', { name: '✓ Integrity passed' }).waitFor();
    const receiptButton = page.getByRole('button', { name: replayReceiptLabel, exact: true });
    assert.equal(await receiptButton.count(), 0);

    const alteredMemo = await readFile(source(cases[0].root + 'profile-b/TOOLS.FPT'));
    alteredMemo[alteredMemo.length - 1] ^= 1;
    await reattachProfileB(page, { name: 'changed.FPT', mimeType: 'application/octet-stream', buffer: alteredMemo });
    await click('Replay release');
    await page.getByRole('alert').filter({ hasText: /Could not reattach changed\.FPT.*Expected TOOLS\.FPT/u }).waitFor();
    assert.equal(await page.getByRole('region', { name: 'Replay result' }).count(), 0);
    assert.equal(await receiptButton.count(), 0);
    await page.locator('main.standalone:visible .original-picker').getByLabel('Choose catalogue memo', { exact: true }).setInputFiles(source(cases[0].root + 'profile-b/TOOLS.FPT'));

    let receiptBytes;
    for (let index = 0; index < 2; index++) {
      await click('Replay release');
      const replay = page.getByRole('region', { name: 'Replay result' });
      await replay.getByText('L-1020 held.', { exact: true }).waitFor();
      assert.match(await replay.innerText(), new RegExp(bundle.manifest.businessDigest, 'u'));
      replays.push(bundle.manifest.businessDigest);
      const next = await assertReplayReceipt(page, bundle);
      if (receiptBytes) assert.deepEqual(next, receiptBytes);
      receiptBytes = next;
    }
    await writeFile(new URL('profile-b-' + engineName + '-replay-receipt.json', results), receiptBytes);
    assert.deepEqual(network, []);
    assert.deepEqual(errors, []);
    const receipt = {
      browser: receiptVersion, host: process.platform, build: bundle.manifest.app.build, businessDigest: bundle.manifest.businessDigest,
      memoKinds, accepted: bundle.manifest.ledger.loans.accepted, held: ['L-1020'], replayed: replays.length,
      modifiedMemoRejected: true, identicalCase: true, requestsAfterLoad: network.length,
    };
    if (engineName === 'firefox') {
      const known = JSON.parse(await readFile(receiptPath('chromium'), 'utf8'));
      assert.equal(receipt.build, known.build);
      assert.equal(receipt.businessDigest, known.businessDigest);
      assert.deepEqual(receiptBytes, await readFile(new URL('profile-b-chromium-replay-receipt.json', results)));
    }
    const json = JSON.stringify(receipt, null, 2) + '\n';
    await writeFile(receiptPath(engineName), json);
    console.log(json);
  } finally { await context.close(); }
}
try {
  const inputs = engineName === 'chromium' ? cases : [];
  for (const fileCase of inputs) {
    const context = await browser.newContext({ acceptDownloads: true });
    try {
      const { page, network, errors } = await boot(context);
      const click = (name) => page.getByRole('button', { name, exact: true }).click();
      const attach = (name, path) => page.getByLabel(name, { exact: true }).setInputFiles(source(fileCase.root + path));
      await attach('Choose catalogue DBF', fileCase.profile + '/TOOLS.DBF');
      await attach('Choose catalogue memo', fileCase.profile + '/TOOLS.' + fileCase.memo);
      await attach('Choose loan DBF', fileCase.profile + '/LOANS.DBF');
      await attach('Choose loan memo', fileCase.profile + '/LOANS.' + fileCase.memo);
      await attach('Attach control report', report);
      await page.getByLabel('Reviewer name or initials').fill('Preflight');
      await click('Read archive');
      await page.getByText('32 / 32', { exact: true }).waitFor();
      await page.getByText('24 / 24', { exact: true }).waitFor();
      for (const [title, confirm] of [['Catalogue', 'catalogue'], ['Loan table', 'loan']]) {
        const card = page.locator('.source-card').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
        await card.getByText('Spot-check memo pairing', { exact: true }).click();
        await card.getByRole('button', { name: 'Confirm ' + confirm + ' memo pairing' }).click();
      }
      await click('Review field mapping');
      const codePage = fileCase.memo === 'DBT' ? 'cp850' : 'windows-1252';
      for (const name of ['Catalogue code page', 'Loan table code page']) {
        await page.getByRole('combobox', { name, exact: true }).selectOption(codePage);
      }
      await page.getByRole('checkbox', { name: fileCase.missingReturn }).check();
      await click('Confirm mappings');
      for (const [label, value] of [['Case branch', 'MAIN'], ['Control date', '2026-04-18'], ['Cutover date', '2026-04-18']]) {
        await page.getByLabel(label, { exact: true }).fill(value);
      }
      await click('Confirm case scope and dates');
      await page.getByLabel('Printed branch', { exact: true }).fill('MAIN');
      await page.getByLabel('Printed control date', { exact: true }).fill('2026-04-18');
      await click('Confirm printed scope');
      await page.getByText('Confirm reviewed lines together', { exact: true }).click();
      await click('Confirm all 19 pending lines');
      await click('Prepare comparison');
      const summary = page.getByRole('region', { name: 'Reconciliation summary' });
      await summary.getByText(/16 accepted · 3 historical/u).waitFor();
      assert.match(await summary.innerText(), /Printed control\s+18/u);
      await page.getByRole('complementary', { name: 'Review issues' }).getByRole('button', { name: new RegExp(fileCase.orphan) }).click();
      const inspected = page.getByRole('region', { name: 'Record inspection' });
      await inspected.getByRole('heading', { name: 'Orphan loan' }).waitFor();
      await inspected.getByText('held', { exact: true }).first().waitFor();
      assert.deepEqual(network, []);
      assert.deepEqual(errors, []);
      receipts.push({ case: fileCase.name, catalogue: 32, loans: 24, printedRows: 18, acceptedBeforeReview: 16,
        orphan: fileCase.orphan, requestsAfterLoad: network.length });
      if (fileCase === cases[0]) {
        await reviewGolden(page);
        const saved = await downloaded(page, 'Download case file');
        assert.deepEqual(network, []);
        assert.deepEqual(errors, []);
        await writeFile(savedPath, saved.buffer);
      }
    } finally { await context.close(); }
  }
  if (engineName === 'chromium') {
    const receipt = JSON.stringify({ browser: receiptVersion, cases: receipts }, null, 2) + '\n';
    await writeFile(new URL('local-case-preflight.json', results), receipt);
    console.log(receipt);
  }
  await finishProfileB({ name: savedName, mimeType: 'application/json', buffer: await readFile(savedPath) });
} finally { await browser.close(); }
