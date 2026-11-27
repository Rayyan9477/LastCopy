import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createReviewBase } from '../../src/domain/review-base.ts';
import { reconcile } from '../../src/domain/reconcile.ts';
import { digest, sha256 } from '../../src/domain/digests.ts';
import { makeRelease } from '../../src/export/bundle.ts';
import { csvCell } from '../../src/export/csv.ts';
import { jsonBytes, jsonlBytes } from '../../src/export/jsonl.ts';
import { outputs } from '../../src/export/manifest.ts';
import { packRelease, unpackRelease } from '../../src/export/zip.ts';
import { decodeCase, encodeCase, makeCase } from '../../src/persistence/case-file.ts';
import type { OriginalDescriptor, OriginalRole } from '../../src/persistence/case-basis.ts';
import { verifyRelease, verifyReleaseFiles } from '../../src/verify/integrity.ts';
import { recompute, replayRelease } from '../../src/verify/replay.ts';
import { readIntake } from '../../src/worker/intake.ts';
import { fixture, reviewed } from './review-fixture.ts';

const root = new URL('../../fixtures/golden/cedar-street/', import.meta.url);
const bytes = (path: string) => new Uint8Array(readFileSync(new URL(path, root)));
const getFile = (path: string, name: string) => new File([bytes(path)], name);
const controlName = 'cedar-street-loans-2026-04-18.pdf';
async function releaseFixture(profile: 'a' | 'b') {
  const previous = await fixture(profile);
  const memoKind = profile === 'a' ? 'dbt' : 'fpt';
  const files: Partial<Record<OriginalRole, File>> = {};
  const originals: OriginalDescriptor[] = [];
  const adapters = [];
  const sources = [];
  for (const origin of previous.prepared.sources) {
    const role = origin.role;
    const memoRole = role === 'catalogue' ? 'catalogue-memo' : 'loans-memo';
    const stem = role === 'catalogue' ? 'TOOLS' : 'LOANS';
    const table = getFile('profile-' + profile + '/' + stem + '.DBF', stem + '.DBF');
    const memoName = stem + '.' + memoKind.toUpperCase();
    const memo = getFile('profile-' + profile + '/' + memoName, memoName);
    files[role] = table;
    files[memoRole] = memo;
    const { result } = await readIntake({ type: 'read', nonce: 1, basisDigest: 'fixture', table, role, companions: [{ file: memo, kind: memoKind }] }, () => {});
    adapters.push(result.adapter);
    const schemaFingerprint = result.schemaFingerprint!;
    sources.push({ ...origin, schemaFingerprint, memo: { ...origin.memo, hash: result.adapter.memo!.sourceSha256!, state: 'structurally-consistent' as const }, mapping: { ...origin.mapping, schemaFingerprint } });
    originals.push({ role, name: table.name, sha256: result.adapter.sourceSha256 },
      { role: memoRole, name: memo.name, sha256: result.adapter.memo!.sourceSha256!, memoKind });
  }
  const report = getFile('report/' + controlName, controlName);
  files.report = report;
  originals.push({ role: 'report', name: report.name, sha256: await sha256(new Uint8Array(await report.arrayBuffer())) });
  const prepared = { ...previous.prepared, sources: [sources[0], sources[1]] as typeof previous.prepared.sources };
  const base = await createReviewBase(prepared, [adapters[0], adapters[1]]);
  const journal = await reviewed(base);
  const run = await reconcile(base, journal);
  const doc = await makeCase(base, journal, { originals, unreadBytes: { catalogue: 0, loans: 0 } }, '43bdfb29-1d22-41c6-a563-f7497bf936c5');
  const release = await makeRelease(doc, run);
  return { base, run, doc, files, release };
}

describe('LC-05 portable persistence and verification', () => {
  it.each(['a', 'b'] as const)('saves, reopens and replays Cedar Street profile %s with the held loan intact', async (profile) => {
    const { doc, files, release, run } = await releaseFixture(profile);
    const reopened = await decodeCase(encodeCase(doc));
    expect(encodeCase(reopened)).toEqual(encodeCase(doc));
    expect(reopened.excerpts.find(({ locator }) => locator.role === 'loans' && locator.recordOrdinal === 20)?.fields.id).toBe('L-1020');
    const replayCase = await recompute(reopened.basis, reopened.journal, files);
    expect(replayCase.run).toMatchObject({ basisDigest: run.basisDigest, decisionSetDigest: run.decisionSetDigest,
      label: 'Reviewed with holds', loans: { accepted: 18, historical: 3, excluded: 2, held: 1 } });
    const zip = packRelease(release.files);
    const verified = await verifyRelease(zip, release.releaseId);
    expect(verified.manifest.outputs.map(({ path }) => path)).toEqual(outputs);
    expect(verified.records.loans.find(({ loanId }) => loanId === 'L-1020')).toMatchObject({
      disposition: 'held', controlMember: false, itemCode: 'T-099', returnDate: null,
    });
    expect(verified.records.exceptions).toContainEqual(expect.objectContaining({ key: 'loans:20', nextAction: 'Shelf check T-099.' }));
    const replay = await replayRelease(verified, files);
    expect(replay.businessDigest).toBe(release.manifest.businessDigest);
    expect(replay.run.sample).toEqual(run.sample);
    const sameRelease = await makeRelease(reopened, replay.run);
    expect(packRelease(sameRelease.files)).toEqual(zip);
    const sample = new TextDecoder().decode(release.files['verification-sheet.html']);
    expect(sample).toContain('loans:20 / L-1020');
    expect(sample).toContain('catalogue:32 / T-099');
    expect(sample.includes('loans:12 / L-1012')).toBe(profile === 'a');
  });

  it('refuses a nonmatching original by filename and exact SHA-256', async () => {
    const { doc, files } = await releaseFixture('a');
    const changed = bytes('profile-a/LOANS.DBF');
    changed[129] ^= 1;
    await expect(recompute(doc.basis, doc.journal, { ...files, loans: new File([changed], 'Modified LOANS.DBF') }))
      .rejects.toThrow(/Modified LOANS.DBF.+Expected LOANS.DBF/u);
    const invalid = structuredClone(doc);
    invalid.revision += 1;
    await expect(decodeCase(encodeCase(invalid))).rejects.toThrow(/fingerprint/u);
  });

  it('names each tampered output and rejects incomplete and unexpected inventories', async () => {
    const { release } = await releaseFixture('a');
    for (const path of outputs) {
      const files = unpackRelease(packRelease(release.files));
      files[path][0] ^= 1;
      await expect(verifyRelease(packRelease(files))).rejects.toThrow(path);
    }
    const { 'loans.jsonl': omitted, ...incomplete } = release.files;
    expect(omitted.length).toBeGreaterThan(0);
    await expect(verifyReleaseFiles({ ...incomplete, extra: new Uint8Array() } as unknown as typeof release.files)).rejects.toThrow('loans.jsonl');
    await expect(verifyRelease(packRelease(release.files), 'f'.repeat(64))).rejects.toThrow('manifest.json');
  });

  it('rederives counts and the hold label even if a manifest is reserialized', async () => {
    const { release } = await releaseFixture('a');
    const wrong = { ...release.manifest, label: 'Reviewed and reconciled' };
    await expect(verifyReleaseFiles({ ...release.files, 'manifest.json': jsonBytes(wrong) })).rejects.toThrow(/label/u);
  });

  it('allows bundle-only integrity for another build and blocks replay', async () => {
    const { doc, files, release } = await releaseFixture('a');
    const previousBuild = { ...doc.basis.app, build: await digest('previous build') };
    const basis = jsonBytes({ ...doc.basis, app: previousBuild });
    const manifest = { ...release.manifest, app: previousBuild, outputs: [...release.manifest.outputs] };
    manifest.outputs[0] = { ...manifest.outputs[0], bytes: basis.length, sha256: await sha256(basis) };
    const verified = await verifyReleaseFiles({ ...release.files, 'basis.json': basis, 'manifest.json': jsonBytes(manifest) });
    await expect(replayRelease(verified, files)).rejects.toThrow(/requires build/u);
  });

  it('retains source text in JSONL and neutralizes spreadsheet triggers', () => {
    for (const value of ['=x', '+1', '-2', '@x', '\ttext', '\rtext', '  =x']) {
      expect(csvCell(value)).toBe('"\''
        + value + '"');
      expect(new TextDecoder().decode(jsonlBytes([{ value }]))).toBe(JSON.stringify({ value }) + '\n');
    }
    expect(csvCell('Watts, 4"')).toBe('"Watts, 4"""');
  });

  it('round-trips canonical typed output under generated display text and report regions', async () => {
    const { base, doc, run } = await releaseFixture('a');
    await fc.assert(fc.asyncProperty(fc.string({ maxLength: 75 }), fc.integer({ min: 1, max: 99 }), async (display, regionStart) => {
      const control = base.prepared.control;
      if (control.kind !== 'report') throw new Error('Expected printed report.');
      const sample = control.confirmed[0];
      const changed = structuredClone(doc);
      const { caseDigest: _old, ...payload } = changed;
      payload.excerpts[0].fields.label = display;
      // Case-file JSON must preserve numeric report regions rather than serializing them as text.
      expect(typeof JSON.parse(new TextDecoder().decode(encodeCase(doc))).basis.prepared.control.confirmed[0].region.x).toBe('number');
      expect(typeof sample.region.x).toBe('number');
      payload.excerpts[0].fields.note = 'screen-' + regionStart;
      const updated = { ...payload, caseDigest: await digest(payload) };
      const reopened = await decodeCase(encodeCase(updated));
      expect(encodeCase(reopened)).toEqual(encodeCase(updated));
      const revised = { ...run, rows: run.rows.map((row, i) => i === 0 ? { ...row, label: display } : row) };
      const release = await makeRelease(reopened, revised);
      const verified = await verifyRelease(packRelease(release.files), release.releaseId);
      expect(verified.records.catalogue[0].displayLabel).toBe(display);
      expect(verified.files['catalogue.jsonl']).toEqual(jsonlBytes(verified.records.catalogue));
      expect(verified.files['loans.jsonl']).toEqual(jsonlBytes(verified.records.loans));
      expect(verified.files['exceptions.jsonl']).toEqual(jsonlBytes(verified.records.exceptions));
    }), { numRuns: 30, seed: 271105 });
  });
});


