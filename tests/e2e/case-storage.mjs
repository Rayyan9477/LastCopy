import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, firefox } from 'playwright';
import { assertGolden, downloaded } from './release.mjs';

// Supply a local Vite server so this probe can exercise the IndexedDB API directly.
const [engine, url] = process.argv.slice(2);
assert.ok(engine === 'chromium' || engine === 'firefox');
assert.match(url ?? '', /^http:\/\/127\.0\.0\.1:\d+\/$/u);
const fixture = JSON.parse(await readFile(new URL('../../test-results/lc-05/cedar-street.lastcopy-case.json', import.meta.url), 'utf8'));
const browser = await (engine === 'chromium' ? chromium : firefox).launch();
try {
  const page = await browser.newPage({ acceptDownloads: true });
  page.setDefaultTimeout(10_000);
  await page.goto(url);
  const result = await page.evaluate(async (source) => {
    const { digest } = await import('/src/domain/digests.ts');
    const { acquireCase } = await import('/src/persistence/lock.ts');
    const { deleteStored, openStored, RevisionConflict, saveRevision } = await import('/src/persistence/autosave.ts');
    const advance = async (previous, updatedAt) => {
      const { caseDigest, ...fields } = previous;
      const next = { ...fields, updatedAt, revision: previous.revision + 1, ancestors: [...(previous.ancestors ?? []), caseDigest] };
      return { ...next, caseDigest: await digest(next) };
    };
    const lease = await acquireCase(source.caseId);
    try {
      const original = await saveRevision(source, null, lease);
      const local = await advance(source, '2026-04-19T11:00:00.000Z');
      const current = await saveRevision(local, original, lease);
      let fork = await advance(source, '2026-04-19T12:00:00.000Z');
      fork = await advance(fork, '2026-04-19T12:01:00.000Z');

      async function refused(doc, expected) {
        try { await saveRevision(doc, expected, lease); return false; }
        catch (error) { if (!(error instanceof RevisionConflict)) throw error; return true; }
      }
      const forkRejected = await refused(fork, current);
      const oldRejected = await refused(source, current);
      let later = await advance(local, '2026-04-19T13:00:00.000Z');
      later = await advance(later, '2026-04-19T13:01:00.000Z');
      const staleHeadRejected = await refused(later, original);
      const retained = (await openStored(source.caseId))?.caseDigest === local.caseDigest;
      const latest = await saveRevision(later, current, lease);
      const saved = (await openStored(source.caseId))?.caseDigest === later.caseDigest;
      await deleteStored(source.caseId, latest, lease);
      const { caseDigest: _digest, ancestors: _history, ...caseFields } = source;
      const previous = { ...caseFields, basis: { ...source.basis, app: { ...source.basis.app, build: '0'.repeat(64) } } };
      await saveRevision({ ...previous, caseDigest: await digest(previous) }, null, lease);
      return { forkRejected, oldRejected, staleHeadRejected, retained, saved };
    } finally { lease.release(); }
  }, fixture);
  assert.deepEqual(result, { forkRejected: true, oldRejected: true, staleHeadRejected: true, retained: true, saved: true });
  await page.evaluate((caseId) => {
    // Queue a head change in the write transaction before its compare operation.
    // The conflict must roll it back and leave the review available to download.
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (key) {
      if (key === caseId && this.name === 'cases' && this.transaction.mode === 'readwrite') {
        this.delete(key);
        IDBObjectStore.prototype.get = get;
      }
      return get.call(this, key);
    };
  }, fixture.caseId);
  await page.getByRole('button', { name: 'Open saved case', exact: true }).click();
  await page.getByRole('button', { name: /Open saved revision/u }).click();
  await page.getByRole('button', { name: 'Use Cedar Street originals', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'The saved revision changed.' }).waitFor();
  await assertGolden(page);
  const checkbox = page.getByRole('checkbox', { name: 'Autosave to this browser' });
  assert.equal(await checkbox.isDisabled(), true);
  const portable = JSON.parse((await downloaded(page, 'Download case file')).buffer.toString('utf8'));
  assert.equal(portable.revision, fixture.revision + 1);
  const stored = await page.evaluate(async (caseId) => {
    const { openStored } = await import('/src/persistence/autosave.ts');
    return openStored(caseId);
  }, fixture.caseId);
  assert.equal(stored.revision, fixture.revision);
  assert.equal(stored.basis.app.build, '0'.repeat(64));
  console.log(engine + ' ' + browser.version() + ': IndexedDB blocked forks and stale writers, accepted a valid continuation, and preserved the downloadable review during a reopen conflict.');
} finally { await browser.close(); }
