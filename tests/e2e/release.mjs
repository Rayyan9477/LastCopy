import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { chromium, firefox } from 'playwright';
import { unzipSync, zipSync } from 'fflate';

export const origin = process.env.LASTCOPY_TEST_URL ?? 'http://127.0.0.1:4187/';
export const proof = new URL('../../test-results/lc-05/', import.meta.url);
const fixture = (path) => fileURLToPath(new URL('../../fixtures/golden/cedar-street/' + path, import.meta.url));
const utf8 = new TextDecoder();
const engines = process.argv.slice(2);
const chosen = new Set(engines.length ? engines : ['chromium', 'firefox']);

export async function boot(context, route = origin) {
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const network = [];
  const errors = [];
  let loaded = false;
  page.on('request', (request) => {
    if (loaded && /^(https?|wss?):/u.test(request.url())) network.push(request.url());
  });
  page.on('websocket', (socket) => { if (loaded) network.push(socket.url()); });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto(route, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready.then(() => true));
  loaded = true;
  return { page, network, errors };
}
const exact = (page, name) => page.getByRole('button', { name, exact: true });
const click = (page, name) => exact(page, name).click();
const review = (page) => page.getByRole('region', { name: 'Record inspection' });
const summary = (page) => page.getByRole('region', { name: 'Reconciliation summary' });
const storage = (page) => page.getByRole('region', { name: 'Save and release' });
const scope = (page) => page.locator('.case-workspace:visible');
const issue = (page, code) => page.getByRole('complementary', { name: 'Review issues' }).getByRole('button', { name: new RegExp(code) });

export async function prepare(page) {
  await click(page, 'Open Cedar Street demo');
  for (const name of ['Review field mapping', 'Confirm mappings', 'Confirm case scope and dates', 'Confirm printed scope'])
    await scope(page).getByRole('button', { name, exact: true }).click();
  await page.getByText('Confirm reviewed lines together', { exact: true }).click();
  await click(page, 'Confirm all 19 pending lines');
  await click(page, 'Prepare comparison');
  await summary(page).getByText(/16 accepted · 3 historical/u).waitFor();
}

export async function decide(page, subject, outcomes, rationale, nextAction, commit = true) {
  await issue(page, subject).click();
  const local = review(page);
  for (const [label, result] of outcomes) await local.getByLabel(label + ' outcome', { exact: false }).selectOption(result);
  await local.getByLabel('Rationale').fill(rationale);
  if (nextAction) await local.getByLabel('Next action').fill(nextAction);
  await local.getByRole('button', { name: 'Preview decision' }).click();
  await exact(page, 'Commit decision').waitFor();
  if (commit) {
    await click(page, 'Commit decision');
    await page.getByText('Decision committed.', { exact: true }).waitFor();
  }
}

export async function assertGolden(page) {
  await summary(page).getByText('✓ Report rows matched 18 of 18', { exact: true }).waitFor();
  assert.match(await summary(page).innerText(), /18 accepted · 3 historical · 2 excluded · 1 held/u);
  await issue(page, 'L-1020').click();
  assert.match(await review(page).innerText(), /Shelf check T-099\./u);
  assert.match(await review(page).innerText(), /Held/u);
}

export async function reviewGolden(page) {
  await storage(page).getByLabel('Autosave to this browser').check();
  await storage(page).getByLabel('Autosave to this browser').isChecked();
  await decide(page, 'L-1017', [['Loan R17', 'accept-open']], 'The printed item and catalogue identify T-007.');
  await decide(page, 'L-1018', [['Loan R18', 'accept-open'], ['Loan R19', 'exclude']], 'The printed item and date identify R18.');
  await decide(page, 'L-1021', [['Loan R21', 'exclude']], 'The deletion marker and the separate L-1005 entry support exclusion.');
  await page.getByText('Exclusion policy', { exact: true }).click();
  await page.getByLabel('Policy rationale').fill('Exclude unreferenced deleted catalogue items.');
  await click(page, 'Preview exclusion policy');
  await click(page, 'Commit decision');
  await page.getByText('Decision committed.', { exact: true }).waitFor();
  await decide(page, 'L-1020', [], 'Item record deleted; tool location unknown.', 'Shelf check T-099.');
  await decide(page, 'T-099', [], 'Item record deleted; tool location unknown.', 'Shelf check T-099.');
  await assertGolden(page);
}

export async function downloaded(page, label) {
  const [file] = await Promise.all([page.waitForEvent('download'), click(page, label)]);
  return { name: file.suggestedFilename(), mimeType: 'application/octet-stream', buffer: await readFile(await file.path()) };
}

export const replayReceiptLabel = 'Download replay receipt';

export async function assertReplayReceipt(page, bundle, downloadedReceipt) {
  const releaseId = createHash('sha256').update(bundle.files['manifest.json']).digest('hex');
  const basis = JSON.parse(utf8.decode(bundle.files['basis.json']));
  const download = downloadedReceipt ?? await downloaded(page, replayReceiptLabel);
  const contents = utf8.decode(download.buffer);
  assert.match(download.name, /\.json$/u);
  assert.ok(download.name.includes(releaseId));
  assert.ok(contents.endsWith('\n'));
  assert.deepEqual(JSON.parse(contents), {
    schema: 'lastcopy.replay-receipt/1',
    releaseId,
    app: bundle.manifest.app,
    basisDigest: bundle.manifest.basisDigest,
    decisionSetDigest: bundle.manifest.decisionSetDigest,
    businessDigest: bundle.manifest.businessDigest,
    originals: basis.originals.map(({ role, sha256 }) => ({ role, sha256 }))
      .sort((a, b) => a.role < b.role ? -1 : a.role > b.role ? 1 : 0),
    heldLoans: [{ key: 'loans:20', loanId: 'L-1020', nextAction: 'Shelf check T-099.' }],
  });
  return download.buffer;
}

export async function release(page) {
  await click(page, 'Release · Reviewed with holds');
  await storage(page).getByText(/Current release · row-keyed · matched/u).waitFor();
  const zip = await downloaded(page, 'Download release ZIP');
  const files = unzipSync(zip.buffer);
  const manifest = JSON.parse(utf8.decode(files['manifest.json']));
  assert.equal(manifest.ledger.loans.held, 1);
  assert.equal(manifest.ledger.loans.accepted, 18);
  const loans = utf8.decode(files['loans.jsonl']).trim().split('\n').map((line) => JSON.parse(line));
  assert.equal(loans.find((loan) => loan.loanId === 'L-1020').disposition, 'held');
  return { zip, files, manifest };
}

export async function attachCase(page, file, checkWrong = false) {
  await click(page, 'Open saved case');
  await page.getByLabel('Choose case file').setInputFiles(file);
  await page.getByRole('heading', { name: 'Reattach originals' }).waitFor();
  if (checkWrong) {
    const wrong = Buffer.from(await readFile(fixture('profile-a/TOOLS.DBF')));
    wrong[128] ^= 1;
    await page.getByLabel('Choose catalogue table', { exact: true }).setInputFiles({ name: 'changed-tools.DBF', mimeType: 'application/octet-stream', buffer: wrong });
    for (const [role, path] of [['catalogue memo', 'profile-a/TOOLS.DBT'], ['loan table', 'profile-a/LOANS.DBF'],
      ['loan memo', 'profile-a/LOANS.DBT'], ['control report', 'report/cedar-street-loans-2026-04-18.pdf']])
      await page.locator('main.standalone').getByLabel('Choose ' + role, { exact: true }).setInputFiles(fixture(path));
    await click(page, 'Reattach originals');
    await page.getByRole('alert').filter({ hasText: /Could not reattach changed-tools\.DBF.+Expected TOOLS\.DBF/u }).waitFor();
  }
  await click(page, 'Use Cedar Street originals');
  await assertGolden(page);
}

export async function verifyReplay(page, bundle, runs = 2) {
  await click(page, 'Verify release');
  const receipt = exact(page, replayReceiptLabel);
  assert.equal(await receipt.count(), 0, 'A fresh verification has no replay receipt');
  await page.getByLabel('Choose release files').setInputFiles(bundle.zip);
  await click(page, 'Check integrity');
  await page.getByRole('heading', { name: '✓ Integrity passed' }).waitFor();
  assert.equal(await receipt.count(), 0, 'Integrity alone has no replay receipt');
  let receiptBytes;
  for (let n = 0; n < runs; ++n) {
    await click(page, 'Use Cedar Street originals');
    await page.getByRole('heading', { name: '✓ Replay matched' }).waitFor();
    const result = page.getByRole('region', { name: 'Replay result' });
    assert.match(await result.innerText(), /L-1020 held/u);
    assert.ok((await result.innerText()).includes(bundle.manifest.businessDigest));
    const disclosure = await receipt.evaluate((button) =>
      (button.getAttribute('aria-describedby') ?? '').split(/\s+/u)
        .map((id) => button.ownerDocument.getElementById(id)?.textContent ?? '').join(' '));
    assert.match(disclosure, /next[- ]action/iu);
    assert.match(disclosure, /reviewer|operator/iu);
    const next = await assertReplayReceipt(page, bundle);
    if (receiptBytes) assert.deepEqual(next, receiptBytes, 'Repeated replays give byte-identical receipts');
    receiptBytes = next;
  }
  return receiptBytes;
}

export async function printCheck(context, bundle) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const print = await context.newPage();
  try {
    for (const path of ['handoff.html', 'verification-sheet.html']) {
      const html = utf8.decode(bundle.files[path]);
      assert.doesNotMatch(html, /<\s*script\b/iu);
      await print.setContent(html, { waitUntil: 'load' });
      for (const format of ['A4', 'Letter']) {
        const pdf = await print.pdf({ format, printBackground: true });
        const task = getDocument({ data: new Uint8Array(pdf), useWasm: false });
        try {
          const doc = await task.promise;
          for (let number = 1; number <= doc.numPages; number++) {
            const page = await doc.getPage(number);
            const viewport = page.getViewport({ scale: 1 });
            const content = (await page.getTextContent()).items.filter((item) => 'str' in item);
            if (number === 1) for (const hash of [bundle.manifest.basisDigest, bundle.manifest.decisionSetDigest, bundle.manifest.businessDigest])
              assert.ok(content.map(({ str }) => str).join('').includes(hash), 'Page one digest in ' + path + ' ' + format);
            assert.ok(content.every((item) => item.transform[4] + item.width <= viewport.width - 10), 'Unclipped ' + path + ' ' + format);
          }
        } finally { await task.destroy(); }
      }
    }
  } finally { await print.close(); }
}

function clearSurface(result) {
  assert.deepEqual(result.network, [], 'HTTP/WebSocket requests after app load');
  assert.deepEqual(result.errors, [], 'Browser errors');
}

async function browserStoredCase(page) {
  await click(page, 'Open saved case');
  await page.getByRole('button', { name: /Open saved revision/u }).click();
  await click(page, 'Use Cedar Street originals');
  await assertGolden(page);
  await storage(page).getByLabel('Autosave to this browser').isChecked();
}

async function interruptAndRecover(context, portable) {
  const original = JSON.parse(utf8.decode(portable.buffer));
  const worker = await boot(context);
  await browserStoredCase(worker.page);
  let writeObserved;
  const started = new Promise((resolve) => { writeObserved = resolve; });
  await worker.page.exposeFunction('lcTestObservedWrite', writeObserved);
  await worker.page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      const request = put.call(this, value, key);
      if (this.name === 'cases') {
        const keepOpen = () => {
          const keepalive = this.get(value.id);
          keepalive.onsuccess = keepOpen;
        };
        keepOpen();
        void window.lcTestObservedWrite();
      }
      return request;
    };
  });
  await decide(worker.page, 'L-1020', [], 'Pending only, never committed.', 'Shelf check T-099.', false);
  const clickCommit = click(worker.page, 'Commit decision').catch(() => {});
  await Promise.race([started, new Promise((_, reject) => {
    const timer = setTimeout(() => reject(new Error('No interrupted IndexedDB write observed.')), 10_000);
    timer.unref();
  })]);
  await worker.page.close({ runBeforeUnload: false });
  await clickCommit;
  const restored = await boot(context);
  await browserStoredCase(restored.page);
  assert.match(await review(restored.page).innerText(), /Item record deleted; tool location unknown\./u);
  assert.doesNotMatch(await review(restored.page).innerText(), /Pending only/u);
  const savedBeforeQuota = await downloaded(restored.page, 'Download case file');
  assert.equal(JSON.parse(utf8.decode(savedBeforeQuota.buffer)).caseDigest, original.caseDigest);
  await restored.page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (this.name === 'cases') throw new DOMException('Simulated quota failure', 'QuotaExceededError');
      return put.call(this, value, key);
    };
  });
  await decide(restored.page, 'L-1020', [], 'Held after quota failure.', 'Shelf check T-099.');
  await storage(restored.page).getByRole('alert').filter({ hasText: /Browser autosave is unavailable/u }).waitFor();
  const fallback = await downloaded(restored.page, 'Download case file');
  const now = JSON.parse(utf8.decode(fallback.buffer));
  assert.equal(now.revision, original.revision + 1);
  assert.match(now.journal.decisions.at(-1).rationale, /Held after quota failure/u);
  await assertGolden(restored.page);
  clearSurface(restored);
  await restored.page.close();
  const recovered = await boot(context);
  await browserStoredCase(recovered.page);
  assert.match(await review(recovered.page).innerText(), /Item record deleted; tool location unknown\./u);
  clearSurface(recovered);
  await recovered.page.close();
  console.log('IndexedDB: closing a tab with an open write retained the last complete revision; simulated quota used portable download fallback.');
}


async function verifyInvalidInputs(context, bundle, savedCase) {
  const probe = await boot(context);
  const { page } = probe;
  const choose = page.getByLabel('Choose release files');
  const expected = page.getByRole('textbox', { name: /^Expected release ID/u });
  const integrity = page.getByRole('heading', { name: '✓ Integrity passed' });
  const replay = page.getByRole('region', { name: 'Replay result' });
  const receipt = exact(page, replayReceiptLabel);

  await verifyReplay(page, bundle, 1);
  await expected.fill('0'.repeat(64));
  assert.equal(await integrity.count(), 0, 'An edited release ID must invalidate the earlier integrity result');
  assert.equal(await replay.count(), 0);
  assert.equal(await receipt.count(), 0);
  await click(page, 'Check integrity');
  await page.getByRole('alert').filter({ hasText: 'manifest.json does not match the expected release ID.' }).waitFor();

  await expected.fill(createHash('sha256').update(bundle.files['manifest.json']).digest('hex'));
  const changed = bundle.files['loans.jsonl'].slice();
  changed[10] ^= 1;
  await choose.setInputFiles({ ...bundle.zip, buffer: Buffer.from(zipSync({ ...bundle.files, 'loans.jsonl': changed }, { level: 0 })) });
  await click(page, 'Check integrity');
  await page.getByRole('alert').filter({ hasText: 'loans.jsonl does not match the manifest length or SHA-256.' }).waitFor();
  assert.equal(await integrity.count(), 0);
  assert.equal(await replay.count(), 0);
  assert.equal(await receipt.count(), 0);

  await choose.setInputFiles(bundle.zip);
  await click(page, 'Check integrity');
  await integrity.waitFor();
  await click(page, 'Use Cedar Street originals');
  await replay.waitFor();
  const wrong = Buffer.from(await readFile(fixture('profile-a/TOOLS.DBF')));
  wrong[128] ^= 1;
  await page.getByLabel('Choose catalogue table', { exact: true }).setInputFiles({ name: 'changed-tools.DBF', mimeType: 'application/octet-stream', buffer: wrong });
  assert.equal(await replay.count(), 0, 'Changing a selected original must invalidate the earlier replay result');
  assert.equal(await receipt.count(), 0);
  await click(page, 'Replay release');
  await page.getByRole('alert').filter({ hasText: /Could not reattach changed-tools\.DBF.+Expected TOOLS\.DBF/u }).waitFor();
  assert.equal(await replay.count(), 0);
  assert.equal(await receipt.count(), 0);
  await integrity.waitFor();
  await click(page, 'Use Cedar Street originals');
  await replay.getByText('L-1020 held.', { exact: true }).waitFor();
  assert.match(await replay.innerText(), new RegExp(bundle.manifest.businessDigest));
  await assertReplayReceipt(page, bundle);

  await choose.setInputFiles(Object.entries(bundle.files).map(([name, bytes]) =>
    ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(bytes) })));
  assert.equal(await receipt.count(), 0, 'Replacing the release selection clears the previous replay receipt');
  await click(page, 'Check integrity');
  await integrity.waitFor();
  assert.equal(await receipt.count(), 0, 'Individual release files also require replay');
  await click(page, 'Use Cedar Street originals');
  await replay.waitFor();
  await assertReplayReceipt(page, bundle);

  await attachCase(page, savedCase);
  const downloadedAgain = await downloaded(page, 'Download case file');
  assert.deepEqual(downloadedAgain.buffer, savedCase.buffer);
  clearSurface(probe);
  await page.close();
  console.log('Verification: changed expectations, bundle bytes and originals were rejected. Valid retry and saved case bytes matched.');
}

async function browserJourney(kind) {
  const engine = kind === 'chromium' ? chromium : firefox;
  const browser = await engine.launch({ headless: true, ...(kind === 'chromium' && process.env.LASTCOPY_CHROME_CHANNEL ? { channel: process.env.LASTCOPY_CHROME_CHANNEL } : {}) });
  try {
    const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 1120 } });
    const primary = await boot(context);
    let caseFile;
    let reference;
    if (kind === 'chromium') {
      await prepare(primary.page);
      await reviewGolden(primary.page);
      caseFile = await downloaded(primary.page, 'Download case file');
      reference = await release(primary.page);
      await writeFile(new URL('cedar-street.lastcopy-case.json', proof), caseFile.buffer);
      await writeFile(new URL('cedar-street.lastcopy-release.zip', proof), reference.zip.buffer);
      await writeFile(new URL('reference.json', proof), JSON.stringify(reference.manifest, null, 2));
      await attachCase(primary.page, caseFile, true);
    } else {
      caseFile = { name: 'cedar-street.lastcopy-case.json', mimeType: 'application/json',
        buffer: await readFile(new URL('cedar-street.lastcopy-case.json', proof)) };
      await attachCase(primary.page, caseFile);
    }
    const replayed = await release(primary.page);
    const known = reference?.manifest ?? JSON.parse(await readFile(new URL('reference.json', proof), 'utf8'));
    assert.equal(replayed.manifest.businessDigest, known.businessDigest);
    if (reference) assert.deepEqual(replayed.zip.buffer, reference.zip.buffer);
    if (kind === 'chromium') {
      await printCheck(context, replayed);
      const second = await boot(context);
      await attachCase(second.page, caseFile);
      await review(second.page).getByText(/This tab is read-only/u).waitFor();
      assert.ok(await review(second.page).getByRole('button', { name: 'Preview decision' }).isDisabled());
      clearSurface(second);
      await second.page.close();
    }
    const replayReceipt = await verifyReplay(primary.page, replayed);
    await writeFile(new URL(kind + '-replay-receipt.json', proof), replayReceipt);
    await primary.page.screenshot({ path: fileURLToPath(new URL(kind + '-replay.png', proof)), fullPage: true });
    clearSurface(primary);
    if (kind === 'chromium') {
      await verifyInvalidInputs(context, replayed, caseFile);
      await interruptAndRecover(context, caseFile);
    }
    await writeFile(new URL(kind + '-metrics.json', proof), JSON.stringify({
      engine: kind === 'chromium' ? 'Chromium' : 'Firefox', version: browser.version(), build: replayed.manifest.app.build,
      replayed: 2, businessDigest: replayed.manifest.businessDigest, requests: primary.network.length, held: ['L-1020'],
      receiptSha256: createHash('sha256').update(replayReceipt).digest('hex'),
    }, null, 2));
    console.log(kind + ' ' + browser.version() + ': reopened Cedar Street, 18 accepted / L-1020 held, two replay digests matched, zero network requests after load.');
  } finally { await browser.close(); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await mkdir(proof, { recursive: true });
  for (const browser of chosen) {
    assert.ok(browser === 'chromium' || browser === 'firefox', 'Expected chromium or firefox.');
    await browserJourney(browser);
  }
}

