import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createReviewBase } from '../../src/domain/review-base.ts';
import { appendDecision, appendEvidence } from '../../src/domain/review-actions.ts';
import { issueIdentity } from '../../src/domain/review-rules.ts';
import { decisionHead, dependencySnapshot } from '../../src/domain/decision-dependencies.ts';
import { emptyJournal } from '../../src/domain/review-types.ts';
import { readJournal } from '../../src/persistence/journal.ts';
import { reconcile } from '../../src/domain/reconcile.ts';
import { digest, sha256 } from '../../src/domain/digests.ts';
import { makeRelease } from '../../src/export/bundle.ts';
import { businessFingerprint } from '../../src/export/records.ts';
import { csvCell } from '../../src/export/csv.ts';
import { jsonBytes, jsonlBytes } from '../../src/export/jsonl.ts';
import { outputs } from '../../src/export/manifest.ts';
import { printContainsSheetSample } from '../../src/export/print.ts';
import { packRelease, unpackRelease } from '../../src/export/zip.ts';
import { continuesCase, decodeCase, encodeCase, makeCase } from '../../src/persistence/case-file.ts';
import { readBasis, validLocator } from '../../src/persistence/case-basis.ts';
import type { OriginalDescriptor, OriginalRole } from '../../src/persistence/case-basis.ts';
import { basisDigests } from '../../src/domain/basis.ts';
import { verifyRelease, verifyReleaseFiles } from '../../src/verify/integrity.ts';
import { recompute, replayRelease } from '../../src/verify/replay.ts';
import { buildReceipt } from '../../src/verify/receipt.ts';
import { readIntake } from '../../src/worker/intake.ts';
import type { Journal, ReviewBase } from '../../src/domain/review-types.ts';
import { actor, decide, fixture, out, reviewed, row } from './review-fixture.ts';

const root = new URL('../../fixtures/golden/cedar-street/', import.meta.url);
const bytes = (path: string) => new Uint8Array(readFileSync(new URL(path, root)));
const getFile = (path: string, name: string) => new File([bytes(path)], name);
const controlName = 'cedar-street-loans-2026-04-18.pdf';
/** Optional in-memory customizations. Table edits mutate a fresh copy of the original bytes before readIntake; files on disk are never written. */
interface ReleaseCustomization {
  tables?: Partial<Record<'catalogue' | 'loans', (table: Uint8Array) => void>>;
  journal?: (base: ReviewBase) => Promise<Journal>;
}
async function releaseFixture(profile: 'a' | 'b', shelfCheck = false, wrongMemoKind = false, custom: ReleaseCustomization = {}) {
  const previous = await fixture(profile);
  const profileKind = profile === 'a' ? 'dbt' : 'fpt';
  const files: Partial<Record<OriginalRole, File>> = {};
  const originals: OriginalDescriptor[] = [];
  const adapters = [];
  const sources = [];
  for (const origin of previous.prepared.sources) {
    const role = origin.role;
    const memoRole = role === 'catalogue' ? 'catalogue-memo' : 'loans-memo';
    const stem = role === 'catalogue' ? 'TOOLS' : 'LOANS';
    const tableBytes = bytes('profile-' + profile + '/' + stem + '.DBF');
    custom.tables?.[role]?.(tableBytes);
    const table = new File([tableBytes], stem + '.DBF');
    const mismatch = wrongMemoKind && role === 'loans';
    const memoKind = mismatch ? (profileKind === 'dbt' ? 'fpt' : 'dbt') : profileKind;
    const memoName = stem + '.' + memoKind.toUpperCase();
    const memo = getFile('profile-' + profile + '/' + stem + '.' + profileKind.toUpperCase(), memoName);
    files[role] = table;
    files[memoRole] = memo;
    const { result } = await readIntake({ type: 'read', nonce: 1, basisDigest: 'fixture', table, role, companions: [{ file: memo, kind: memoKind }],
      selectedMemoIndex: mismatch ? 0 : undefined }, () => {});
    adapters.push(result.adapter);
    const schemaFingerprint = result.schemaFingerprint!;
    sources.push({ ...origin, sha256: result.adapter.sourceSha256, schemaFingerprint, memo: { ...origin.memo, hash: result.adapter.memo!.sourceSha256!, state: result.adapter.memo!.pairing }, mapping: { ...origin.mapping, schemaFingerprint } });
    originals.push({ role, name: table.name, sha256: result.adapter.sourceSha256 },
      { role: memoRole, name: memo.name, sha256: result.adapter.memo!.sourceSha256!, memoKind });
  }
  const report = getFile('report/' + controlName, controlName);
  files.report = report;
  originals.push({ role: 'report', name: report.name, sha256: await sha256(new Uint8Array(await report.arrayBuffer())) });
  const prepared = { ...previous.prepared, sources: [sources[0], sources[1]] as typeof previous.prepared.sources };
  const base = await createReviewBase(prepared, [adapters[0], adapters[1]]);
  let journal = custom.journal ? await custom.journal(base) : await reviewed(base);
  if (shelfCheck) {
    journal = await appendEvidence(base, journal, await reconcile(base, journal), {
      kind: 'shelf-check', result: 'present', subject: 'T-099', checkedOn: '2026-04-20',
      actor, note: 'Fixture shelf check found the tool.',
    });
    const citations = journal.evidence.map(({ id }) => ({ kind: 'evidence' as const, id }));
    journal = await decide(base, journal, 'ORPHAN_LOAN', 'L-1020',
      [{ key: 'loans:20', outcome: 'accept-historical', closedByEvidence: true }], citations);
    journal = await decide(base, journal, 'DELETED_ROW', 'T-099', [out('catalogue:32', 'accept-open')], citations);
  }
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

describe('replay receipt', () => {
  const textOf = (receipt: Uint8Array) => new TextDecoder().decode(receipt);
  const allowed = ['app', 'basisDigest', 'businessDigest', 'decisionSetDigest', 'heldLoans', 'originals', 'releaseId', 'schema'];

  it.each(['a', 'b'] as const)('documents the matched Cedar Street replay for profile %s with a fixed field allowlist', async (profile) => {
    const { files, release, doc } = await releaseFixture(profile);
    const verified = await verifyRelease(packRelease(release.files), release.releaseId);
    const first = await replayRelease(verified, files);
    const second = await replayRelease(verified, files);
    const { receipt, bytes } = first.receipt;
    expect(Object.keys(receipt).sort()).toEqual(allowed);
    expect(Object.keys(receipt.app).sort()).toEqual(['build', 'version']);
    expect(receipt.originals.every((item) => Object.keys(item).sort().join() === 'role,sha256')).toBe(true);
    expect(receipt).toMatchObject({ schema: 'lastcopy.replay-receipt/1', releaseId: release.releaseId, basisDigest: release.manifest.basisDigest,
      decisionSetDigest: release.manifest.decisionSetDigest, businessDigest: release.manifest.businessDigest,
      app: { version: doc.basis.app.version, build: doc.basis.app.build } });
    expect(receipt.originals.map(({ role }) => role)).toEqual(['catalogue', 'catalogue-memo', 'loans', 'loans-memo', 'report']);
    expect(receipt.originals).toEqual(doc.basis.originals.map(({ role, sha256 }) => ({ role, sha256 }))
      .sort((a, b) => a.role < b.role ? -1 : 1));
    const held = verified.records.loans.filter(({ disposition }) => disposition === 'held');
    expect(held.length).toBe(1);
    expect(receipt.heldLoans).toEqual([{ key: 'loans:20', loanId: 'L-1020', nextAction: 'Shelf check T-099.' }]);
    expect(bytes).toEqual(jsonBytes(receipt));
    expect(second.receipt.bytes).toEqual(bytes);
    expect(JSON.parse(textOf(bytes))).toEqual(receipt);
    const text = textOf(bytes);
    for (const original of doc.basis.originals) expect(text).not.toContain(original.name);
    for (const { borrowerRef } of verified.records.loans) if (borrowerRef) expect(text).not.toContain(borrowerRef);
    for (const { rationale } of verified.journal.decisions) if (rationale && rationale.length >= 12 && rationale !== 'Shelf check T-099.') expect(text).not.toContain(rationale);
  });

  it.each(['a', 'b'] as const)('gives no receipt for an altered source in profile %s', async (profile) => {
    const { files, release } = await releaseFixture(profile);
    const verified = await verifyRelease(packRelease(release.files), release.releaseId);
    const changed = bytes('profile-' + profile + '/LOANS.DBF');
    changed[129] ^= 1;
    await expect(replayRelease(verified, { ...files, loans: new File([changed], 'LOANS.DBF') })).rejects.toThrow(/Expected LOANS.DBF/u);
  });

  it.each(['a', 'b'] as const)('clears the held receipt row after recorded shelf evidence in profile %s', async (profile) => {
    const { files, release } = await releaseFixture(profile, true);
    const verified = await verifyRelease(packRelease(release.files), release.releaseId);
    expect(verified.journal.decisions.some(({ nextAction }) => nextAction === 'Shelf check T-099.')).toBe(true);
    const replay = await replayRelease(verified, files);
    expect(replay.run.label).toBe('Reviewed and reconciled');
    expect(replay.receipt.receipt.heldLoans).toEqual([]);
    expect(textOf(replay.receipt.bytes)).not.toContain('Shelf check T-099.');
  });

  it('gives no receipt for a release recorded under another build', async () => {
    const { doc, files, release } = await releaseFixture('a');
    const previousBuild = { ...doc.basis.app, build: await digest('previous build') };
    const basis = jsonBytes({ ...doc.basis, app: previousBuild });
    const manifest = { ...release.manifest, app: previousBuild, outputs: [...release.manifest.outputs] };
    manifest.outputs[0] = { ...manifest.outputs[0], bytes: basis.length, sha256: await sha256(basis) };
    const verified = await verifyReleaseFiles({ ...release.files, 'basis.json': basis, 'manifest.json': jsonBytes(manifest) });
    await expect(replayRelease(verified, files)).rejects.toThrow(/requires build/u);
  });

  // Bind the synthetic typed records to the digest before exercising the serializer.
  it('keeps duplicate loan IDs apart and separates missing, empty and recorded next actions', async () => {
    const { files, release } = await releaseFixture('a');
    const verified = await verifyRelease(packRelease(release.files), release.releaseId);
    const real = await replayRelease(verified, files);
    const records = structuredClone(real.records);
    const hold = (index: number, loanId: string | null) => { records.loans[index] = { ...records.loans[index], disposition: 'held', loanId }; };
    hold(4, 'L-1020'); hold(5, 'L-1020'); hold(6, null); hold(7, 'L-X');
    const row = (index: number, nextAction: string | null, disposition: 'held' | 'excluded' = 'held') => ({
      ...real.records.exceptions.find((item) => item.kind === 'row')!, key: records.loans[index].key, disposition, nextAction });
    records.exceptions.push(row(4, ''), row(5, null), row(7, 'Obsolete text.', 'excluded'));
    await expect(buildReceipt(verified, { ...real, records })).rejects.toThrow(/differs/u);
    const businessDigest = await businessFingerprint(records);
    const { receipt, bytes } = await buildReceipt({ ...verified, manifest: { ...verified.manifest, businessDigest } },
      { ...real, records, businessDigest });
    const byKey = new Map(receipt.heldLoans.map((item) => [item.key, item]));
    expect(receipt.heldLoans.map(({ key }) => key)).toEqual(['loans:20', 'loans:5', 'loans:6', 'loans:7', 'loans:8']);
    expect(byKey.get('loans:5')).toEqual({ key: 'loans:5', loanId: 'L-1020', nextAction: '' });
    expect(byKey.get('loans:6')).toEqual({ key: 'loans:6', loanId: 'L-1020', nextAction: null });
    expect(byKey.get('loans:7')).toEqual({ key: 'loans:7', loanId: null, nextAction: null });
    expect(byKey.get('loans:8')).toEqual({ key: 'loans:8', loanId: 'L-X', nextAction: null });
    expect(byKey.get('loans:20')?.nextAction).toBe('Shelf check T-099.');
    expect(textOf(bytes)).not.toContain('Obsolete text.');
  });

  it('refuses to build when the recomputed digest differs from the manifest', async () => {
    const { files, release } = await releaseFixture('a');
    const verified = await verifyRelease(packRelease(release.files), release.releaseId);
    const real = await replayRelease(verified, files);
    await expect(buildReceipt(verified, { ...real, businessDigest: 'f'.repeat(64) })).rejects.toThrow(/differs/u);
  });
});

// Release hardening (.kiro/specs/release-hardening). Each view below is an in-memory copy of a verified release. Nothing is
// re-hashed, packed or written, so these inputs are never a trusted release; they check that replay fails closed.
describe('R1/C1 replay compares regenerated print outputs and limits', () => {
  const printPaths = ['handoff.html', 'verification-sheet.html'] as const;
  const named = (path: string) => new RegExp(path.replace('.', '\\.'), 'u');
  const withFile = (verified: Awaited<ReturnType<typeof verifyRelease>>, path: string, text: string) =>
    ({ ...verified, files: { ...verified.files, [path]: new TextEncoder().encode(text) } }) as typeof verified;

  it.each(printPaths)('R1/C1 fails replay naming %s when its bytes are replaced by neutral text', async (path) => {
    const { files, release } = await releaseFixture('a');
    const verified = await verifyRelease(packRelease(release.files), release.releaseId);
    await expect(replayRelease(withFile(verified, path, 'Neutral replacement text, not the generated output.\n'), files))
      .rejects.toThrow(named(path));
  }, 60_000);

  it('R1/C1 fails replay naming limits when manifest limits are replaced by neutral text', async () => {
    const { files, release } = await releaseFixture('a');
    const verified = await verifyRelease(packRelease(release.files), release.releaseId);
    expect(verified.manifest.limits.length).toBeGreaterThan(0);
    const changed = { ...verified, manifest: { ...verified.manifest, limits: ['Neutral replacement limit text.'] } } as typeof verified;
    await expect(replayRelease(changed, files)).rejects.toThrow(/limits/u);
    const emptied = { ...verified, manifest: { ...verified.manifest, limits: [] } } as typeof verified;
    await expect(replayRelease(emptied, files)).rejects.toThrow(/limits/u);
  }, 60_000);

  it('R1/C1 replays an unmodified release and rejects any differing print text', async () => {
    const { files, release } = await releaseFixture('a');
    const verified = await verifyRelease(packRelease(release.files), release.releaseId);
    await expect(replayRelease(verified, files)).resolves.toMatchObject({ businessDigest: release.manifest.businessDigest });
    await fc.assert(fc.asyncProperty(fc.constantFrom(...printPaths), fc.string({ maxLength: 40 }), async (path, text) => {
      // The prefix keeps every generated text different from the real generated output.
      await expect(replayRelease(withFile(verified, path, 'Neutral text: ' + text), files)).rejects.toThrow(named(path));
    }), { numRuns: 6, seed: 271106 });
  }, 120_000);
});

describe('R3/C3 zero-length memo locators', () => {
  const sourceSha256 = 'a'.repeat(64);
  const locator = (role: string, length: number) => ({ sourceSha256, role, byteRange: { start: 512, length }, recordOrdinal: 1, field: 'NOTE' });

  it('R3/C3 accepts length 0 for a recognized memo payload role', () => {
    for (const role of ['catalogue-memo', 'loans-memo']) expect(validLocator(locator(role, 0))).toBe(true);
  });

  it('R3/C3 keeps length 1 or more required for non-memo locators and rejects bad lengths everywhere', () => {
    for (const role of ['catalogue', 'loans']) expect(validLocator(locator(role, 0))).toBe(false);
    fc.assert(fc.property(fc.constantFrom('catalogue', 'loans', 'catalogue-memo', 'loans-memo'), fc.integer({ min: 1, max: 1_000_000 }),
      (role, length) => validLocator(locator(role, length))), { seed: 271107 });
    fc.assert(fc.property(fc.constantFrom('catalogue', 'loans', 'catalogue-memo', 'loans-memo', 'report', 'other'),
      fc.oneof(fc.integer({ min: -1_000, max: -1 }), fc.double({ noInteger: true, noNaN: true, min: 0, max: 100 })),
      (role, length) => !validLocator(locator(role, length))), { seed: 271108 });
    expect(validLocator(locator('report', 5))).toBe(false);
  });
});

describe('R4/C10 century pivot range 0..99', () => {
  async function basisWithPivot(centuryPivot: number) {
    const { doc } = await releaseFixture('a');
    const raw = JSON.parse(JSON.stringify(doc.basis)) as typeof doc.basis;
    const loans = raw.prepared.sources[1].mapping;
    if (loans.role !== 'loans') throw new Error('Expected the loans mapping.');
    loans.characterDatePolicy = { format: 'DD/MM/YY', centuryPivot };
    return JSON.parse(JSON.stringify({ ...raw, ...(await basisDigests(raw.prepared)) })) as unknown;
  }

  it('R4/C10 round-trips every integer pivot 0..99 through case-basis decode', async () => {
    await fc.assert(fc.asyncProperty(fc.integer({ min: 0, max: 99 }), async (pivot) => {
      const basis = await readBasis(await basisWithPivot(pivot));
      const mapping = basis.prepared.sources[1].mapping;
      expect(mapping.role === 'loans' && mapping.characterDatePolicy).toEqual({ format: 'DD/MM/YY', centuryPivot: pivot });
    }), { numRuns: 12, seed: 271109 });
    for (const pivot of [0, 99]) await expect(readBasis(await basisWithPivot(pivot))).resolves.toBeDefined();
  });

  it.each([100, -1, 1.5, 150])('R4/C10 rejects pivot %s in case-basis decode', async (pivot) => {
    await expect(readBasis(await basisWithPivot(pivot))).rejects.toThrow(/character date policy/u);
  });
});



describe('December 3 decision and standalone release validation', () => {
  it('rejects journal closures without independent evidence and keeps the loan held when applying review rules', async () => {
    const base = await fixture();
    const before = await reconcile(base, emptyJournal());
    const orphan = before.issues.find(({ code, subject }) => code === 'ORPHAN_LOAN' && subject === 'L-1020')!;
    await fc.assert(fc.asyncProperty(fc.string({ minLength: 1, maxLength: 35 }), async (note) => {
      const outcomes = [{ ...out('loans:20', 'accept-historical'), closedByEvidence: true as const }];
      const citations = [{ kind: 'row' as const, key: 'loans:20' as const }];
      const snapshot = dependencySnapshot(base, emptyJournal(), orphan, outcomes, citations);
      const fields = { issueKey: orphan.key, role: orphan.role, code: orphan.code, subject: orphan.subject,
        basisDigest: base.basisDigest, dependencyDigest: await sha256(new TextEncoder().encode(snapshot)),
        dependencySnapshot: snapshot, actor, rationale: 'Closure ' + note, recordedAt: '2026-04-20T12:00:00.000Z', outcomes, citations };
      const journal = { ...emptyJournal(), decisions: [{ ...fields, id: await digest(fields) }] };
      expect((await reconcile(base, journal)).rows.find(({ key }) => key === 'loans:20')?.disposition).toBe('held');
      await expect(readJournal(journal)).rejects.toThrow(/independent evidence/u);
    }), { seed: 120305, numRuns: 12 });
  });

  it.each(['a', 'b'] as const)('rejects typed dispositions that contradict a current hold in profile %s', async (profile) => {
    const { doc, run } = await releaseFixture(profile);
    expect(await decisionHead({ prepared: doc.basis.prepared }, doc.journal)).toBe(run.decisionSetDigest);
    const changed = { ...run, rows: run.rows.map((row) => row.key === 'loans:20'
      ? { ...row, disposition: 'excluded' as const } : row) };
    const bundle = await makeRelease(doc, { ...changed, control: { ...run.control, possible: [18, 18] },
      loans: { ...run.loans, excluded: 3, held: 0 } });
    await expect(verifyReleaseFiles(bundle.files)).rejects.toThrow(/decision|disposition/iu);
  });
});

it('reopens and replays a release with an explicitly selected different memo kind', async () => {
  const { doc, files, release } = await releaseFixture('a', false, true);
  expect(doc.basis.prepared.sources[1].memo?.state).toBe('inconsistent');
  const decoded = await decodeCase(encodeCase(doc));
  const restored = await recompute(decoded.basis, decoded.journal, files);
  expect(restored.run.loans).toMatchObject({ accepted: 18, held: 1 });
  const verified = await verifyRelease(packRelease(release.files));
  expect((await replayRelease(verified, files)).receipt.receipt.heldLoans).toContainEqual(expect.objectContaining({ loanId: 'L-1020' }));
});

it('prints report scope and unresolved comparison issues in the standalone handoff', async () => {
  const { doc, base } = await releaseFixture('a');
  let journal = await reviewed(base, { wrongDelete: true });
  journal = await decide(base, journal, 'ROW_OVERRIDE', 'loans:16', [out('loans:16', 'exclude')], [row('loans:16')], { override: 'loans:16' });
  const revision = await makeCase(base, journal, doc.basis, doc.caseId, doc);
  const artifact = await makeRelease(revision, await reconcile(base, journal));
  const verified = await verifyReleaseFiles(artifact.files);
  const handoff = new TextDecoder().decode(verified.files['handoff.html']);
  for (const text of ['Printed scope · MAIN · 2026-04-18', 'REPORT_LINE_UNMATCHED', 'L-1016', 'NOT_ON_REPORT', 'L-1021']) {
    expect(handoff).toContain(text);
  }
});

it('rejects passive print structure changes, replaced limits and unexpected manifest fields', async () => {
  const { release } = await releaseFixture('a');
  const manifest = release.manifest;
  const sheetText = new TextDecoder().decode(release.files['verification-sheet.html']);
  const sheet = new TextEncoder().encode(sheetText.replace('<table>', '<section><table>'));
  const listed = await Promise.all(manifest.outputs.map(async (record) => record.path !== 'verification-sheet.html' ? record
    : { ...record, bytes: sheet.length, sha256: await sha256(sheet) }));
  await expect(verifyReleaseFiles({ ...release.files, 'verification-sheet.html': sheet,
    'manifest.json': jsonBytes({ ...manifest, outputs: listed }) })).rejects.toThrow(/safe printable structure/u);
  await expect(verifyReleaseFiles({ ...release.files, 'manifest.json': jsonBytes({ ...manifest, limits: [] }) })).rejects.toThrow(/limits/u);
  await expect(verifyReleaseFiles({ ...release.files, 'manifest.json': jsonBytes({ ...manifest, dates: { ...manifest.dates, extra: 'unknown' } }) }))
    .rejects.toThrow(/unrecognized fields/u);
});

it('rejects unsafe case revision bounds on read and write', async () => {
  const { doc, base } = await releaseFixture('a');
  const { caseDigest: _hash, ...payload } = doc;
  const exhausted = { ...payload, revision: 2 ** 31 - 1 };
  const last = await decodeCase(encodeCase({ ...exhausted, caseDigest: await digest(exhausted) }));
  const nextJournal = await reviewed(base, { wrongAlias: true });
  await expect(makeCase(base, nextJournal, doc.basis, doc.caseId, last)).rejects.toThrow(/revision limit/u);
  await expect(decodeCase(jsonBytes({ ...doc, revision: Number.MAX_SAFE_INTEGER }))).rejects.toThrow(/Invalid Last Copy case/u);
});

describe('portable saved-case revision history', () => {
  const head = (doc: Awaited<ReturnType<typeof makeCase>>) => ({ revision: doc.revision, digest: doc.caseDigest });

  it('extends a legacy case at its actual revision and keeps the history through later changes', async () => {
    const { base, doc } = await releaseFixture('a');
    const { caseDigest: _digest, ...fields } = doc;
    const legacyPayload = { ...fields, revision: 7 };
    const legacy = await decodeCase(jsonBytes({ ...legacyPayload, caseDigest: await digest(legacyPayload) }));
    expect(legacy.ancestors).toBeUndefined();
    expect(continuesCase(legacy, head(legacy))).toBe(true);
    expect(continuesCase(legacy, head(doc))).toBe(false);

    const changed = await reviewed(base, { wrongAlias: true });
    const first = await makeCase(base, changed, doc.basis, doc.caseId, legacy);
    const next = await makeCase(base, doc.journal, doc.basis, doc.caseId, first);
    const fork = await makeCase(base, emptyJournal(), doc.basis, doc.caseId, legacy);
    const decoded = await decodeCase(encodeCase(next));
    expect(decoded.revision).toBe(9);
    expect(decoded.ancestors).toEqual([legacy.caseDigest, first.caseDigest]);
    expect(continuesCase(decoded, head(legacy))).toBe(true);
    expect(continuesCase(decoded, head(first))).toBe(true);
    expect(continuesCase(decoded, head(fork))).toBe(false);
    expect(continuesCase(decoded, head(doc))).toBe(false);
    expect(continuesCase(first, head(decoded))).toBe(false);
    expect(await makeCase(base, doc.journal, doc.basis, doc.caseId, decoded)).toBe(decoded);
  });

  it('rejects malformed history even with a recomputed case fingerprint', async () => {
    const { doc } = await releaseFixture('b');
    const { caseDigest, ...fields } = doc;
    for (const ancestors of [[], ['bad digest'], [caseDigest, caseDigest], [caseDigest, 'b'.repeat(64), 'c'.repeat(64)]]) {
      const payload = { ...fields, revision: 3, ancestors };
      await expect(decodeCase(jsonBytes({ ...payload, caseDigest: await digest(payload) }))).rejects.toThrow(/invalid case revision history/iu);
    }
    const payload = { ...fields, revision: 2, ancestors: [caseDigest] };
    await expect(decodeCase(jsonBytes({ ...payload, ancestors: ['f'.repeat(64)], caseDigest: await digest(payload) })))
      .rejects.toThrow(/fingerprint does not match/u);
  });
});

it.each(['a', 'b'] as const)('lifts a precautionary row hold without clearing other issues in profile %s', async (profile) => {
  const { doc, base, files } = await releaseFixture(profile);
  const key = 'loans:5';
  const override = { override: key, nextAction: 'Confirm the loan before migration.' } as const;
  await expect(decide(base, doc.journal, 'ROW_OVERRIDE', key, [out(key, 'accept-open')], [row(key)], override))
    .rejects.toThrow(/existing hold or exclusion/u);
  const held = await decide(base, doc.journal, 'ROW_OVERRIDE', key, [out(key, 'hold')], [row(key)], override);
  expect((await reconcile(base, held)).loans).toMatchObject({ accepted: 17, held: 2 });
  await expect(decide(base, held, 'ROW_OVERRIDE', key, [out(key, 'accept-historical')], [row(key)], override))
    .rejects.toThrow(/cutover/u);
  const cleared = await decide(base, held, 'ROW_OVERRIDE', key, [out(key, 'accept-open')], [row(key)], override);
  const run = await reconcile(base, cleared);
  expect(run.loans).toMatchObject({ accepted: 18, held: 1 });
  const updated = await makeCase(base, cleared, doc.basis, doc.caseId, doc);
  const release = await makeRelease(updated, run);
  const verified = await verifyReleaseFiles(release.files);
  expect(verified.records.exceptions).toContainEqual(expect.objectContaining({ kind: 'issue', code: 'ROW_OVERRIDE', state: 'resolved' }));
  expect(verified.records.exceptions.some((entry) => entry.kind === 'row' && entry.key === key)).toBe(false);
  expect((await replayRelease(verified, files)).receipt.receipt.heldLoans.map(({ loanId }) => loanId)).toEqual(['L-1020']);
});

it('rejects malformed decision fields on both authoring and journal read', async () => {
  const base = await fixture();
  const journal = emptyJournal();
  const run = await reconcile(base, journal);
  const issue = run.issues.find(({ code, subject }) => code === 'ORPHAN_LOAN' && subject === 'L-1020')!;
  const key = 'loans:20';
  const draft = { actor, issueKey: await issueIdentity(issue), rationale: 'Retain this loan for review.',
    citations: [row(key)], outcomes: [out(key, 'hold')], nextAction: 'Check the shelf.' };
  const valid = await appendDecision(base, journal, run, draft);
  for (const [change, timestamp, message] of [
    [{ rationale: ' ' }, undefined, /Rationale/u],
    [{ actor: 'x'.repeat(101) }, undefined, /Reviewer/u],
    [{ nextAction: undefined }, undefined, /Next action/u],
    [{}, 'banana', /timestamp/u],
    [{ outcomes: [{ ...out(key, 'hold'), item: '' }] }, undefined, /item/u],
  ] as const) {
    const shaped = { ...draft, ...change, outcomes: 'outcomes' in change ? [...change.outcomes] : draft.outcomes };
    await expect(appendDecision(base, journal, run, shaped, timestamp)).rejects.toThrow(message);
    const { id: _old, ...record } = valid.decisions[0];
    const changed = { ...record, ...change, recordedAt: timestamp ?? record.recordedAt };
    await expect(readJournal({ ...valid, decisions: [{ ...changed, id: await digest(changed) }] }))
      .rejects.toThrow(/required|Invalid decision event|timestamp/u);
  }
});

it('rejects a printable sheet with a held row removed', async () => {
  const { release } = await releaseFixture('a');
  const sheet = new TextDecoder().decode(release.files['verification-sheet.html']);
  const output = new TextEncoder().encode(sheet.replace(/<tr><td>loans:20 \/ L-1020<\/td>.*?<\/tr>/u, ''));
  expect(output.length).toBeLessThan(release.files['verification-sheet.html'].length);
  const listed = await Promise.all(release.manifest.outputs.map(async (entry) => entry.path === 'verification-sheet.html'
    ? { ...entry, bytes: output.length, sha256: await sha256(output) } : entry));
  await expect(verifyReleaseFiles({ ...release.files, 'verification-sheet.html': output,
    'manifest.json': jsonBytes({ ...release.manifest, outputs: listed }) })).rejects.toThrow(/held row/u);
});

it.each(['a', 'b'] as const)('checks the printable open-loan sample against the typed register in profile %s', async (profile) => {
  const { release } = await releaseFixture(profile);
  const { records, manifest } = await verifyReleaseFiles(release.files);
  const sheet = new TextDecoder().decode(release.files['verification-sheet.html']);
  const draws = [...sheet.matchAll(/<tr><td>(loans:\d+) \/ [^<]*<\/td>[^]*?<\/tr>/gu)]
    .filter(([row]) => row.includes('Deterministic draw'));
  expect(draws).toHaveLength(2);
  const [row, key] = draws[0];
  const withoutDraw = sheet.replace(row, '');
  expect(printContainsSheetSample(withoutDraw, records, manifest.dates.control)).toBe(false);
  const wrongBorrower = row.replace(/^(<tr><td>[^<]*<\/td><td>[^<]*<\/td><td>)[^<]*/u, '$1Unrelated borrower');
  expect(printContainsSheetSample(sheet.replace(row, wrongBorrower), records, manifest.dates.control)).toBe(false);
  const postControl = { ...records, loans: records.loans.map((loan) => loan.key === key ? { ...loan, issueDate: '2026-04-19' } : loan) };
  expect(printContainsSheetSample(sheet, postControl, manifest.dates.control)).toBe(false);
  const markedPostControl = sheet.replace(row, row.replace('Deterministic draw', 'Post-control issue date'));
  expect(printContainsSheetSample(markedPostControl, postControl, manifest.dates.control)).toBe(false);
});


// Round 4 Q1 (.kiro/specs/review-round-4 R1). Each case is a release the current writer produces from a valid case. Table edits are made to
// in-memory copies of the Cedar Street DBF bytes before readIntake, so the case basis and exact source replay both use the edited bytes.
// The prior verifier rejected each of these releases before exact source replay.
describe('R1 genuine writer releases pass integrity and exact replay (Q1)', () => {
  /** Finds a field's byte offset from the DBF header descriptors instead of hard-coding it. */
  function fieldSlot(table: Uint8Array, name: string) {
    const view = new DataView(table.buffer, table.byteOffset, table.byteLength);
    const headerLength = view.getUint16(8, true);
    const recordLength = view.getUint16(10, true);
    let offset = 1; // byte 0 of each record is the deletion flag
    for (let at = 32; at + 32 <= headerLength && table[at] !== 0x0d; at += 32) {
      const label = new TextDecoder('latin1').decode(table.subarray(at, at + 11)).replace(/\0[\s\S]*$/u, '');
      const length = table[at + 16];
      if (label.toUpperCase() === name) return { offset, length, headerLength, recordLength };
      offset += length;
    }
    throw new Error('Field ' + name + ' is not in the table header.');
  }
  /** Writes space-padded ASCII text into one character field of one 1-based record. An empty string makes the field blank. */
  function setField(table: Uint8Array, ordinal: number, name: string, text: string) {
    const slot = fieldSlot(table, name);
    const start = slot.headerLength + (ordinal - 1) * slot.recordLength + slot.offset;
    if (text.length > slot.length || start + slot.length > table.length) throw new Error('Edit does not fit ' + name + '.');
    const cell = new Uint8Array(slot.length).fill(0x20);
    for (let i = 0; i < text.length; i += 1) cell[i] = text.charCodeAt(i);
    table.set(cell, start);
  }
  const heldNextAction = 'Shelf check T-099.';

  async function verifyGenuine(profile: 'a' | 'b', custom: ReleaseCustomization) {
    const { files, release, run } = await releaseFixture(profile, false, false, custom);
    expect(run.label).toBe('Reviewed with holds');
    expect(release.manifest.label).toBe('Reviewed with holds');
    expect(run.rows.find(({ key }) => key === 'loans:20')?.disposition).toBe('held');
    // Standalone integrity on the packed bundle, bound to the release ID.
    const verified = await verifyRelease(packRelease(release.files), release.releaseId);
    expect(verified.manifest.label).toBe('Reviewed with holds');
    expect(verified.records.loans.find(({ key }) => key === 'loans:20')).toMatchObject({
      loanId: 'L-1020', disposition: 'held', itemCode: 'T-099', returnDate: null });
    expect(verified.records.exceptions).toContainEqual(expect.objectContaining({ kind: 'row', key: 'loans:20', nextAction: heldNextAction }));
    // Exact source replay over the same (edited) original bytes.
    const replay = await replayRelease(verified, files);
    expect(replay.businessDigest).toBe(release.manifest.businessDigest);
    expect(replay.run.label).toBe('Reviewed with holds');
    expect(replay.receipt.receipt.heldLoans).toContainEqual({ key: 'loans:20', loanId: 'L-1020', nextAction: heldNextAction });
    return { verified, run };
  }
  const loanRecord = (verified: Awaited<ReturnType<typeof verifyRelease>>, key: string) => verified.records.loans.find((entry) => entry.key === key)!;
  const catalogueRecord = (verified: Awaited<ReturnType<typeof verifyRelease>>, key: string) => verified.records.catalogue.find((entry) => entry.key === key)!;

  it.each(['a', 'b'] as const)('FP-1 accepts a blank-member loan closed by shelf check on its raw item T7 after the T-007 alias in profile %s', async (profile) => {
    const { verified } = await verifyGenuine(profile, {
      tables: { loans: (table) => setField(table, 17, 'MEMBER', '') },
      journal: async (base) => {
        let journal = await reviewed(base);
        journal = await appendEvidence(base, journal, await reconcile(base, journal), {
          kind: 'shelf-check', result: 'present', subject: 'T7', checkedOn: '2026-04-20', actor, note: 'Fixture shelf check found the raw item.',
        });
        const citations = journal.evidence.map(({ id }) => ({ kind: 'evidence' as const, id }));
        return decide(base, journal, 'VALUE_UNKNOWN', 'L-1017',
          [{ key: 'loans:17', outcome: 'accept-historical', closedByEvidence: true }], citations);
      },
    });
    // Both decisions are present: the normal alias to T-007 and the closure whose evidence names the raw code.
    expect(verified.journal.decisions.filter(({ outcomes }) => outcomes.some(({ key }) => key === 'loans:17')).map(({ code }) => code).sort())
      .toEqual(['ITEM_ALIAS', 'VALUE_UNKNOWN']);
    expect(verified.journal.decisions.find(({ code }) => code === 'ITEM_ALIAS')?.outcomes[0]).toMatchObject({ key: 'loans:17', item: 'T-007' });
    expect(verified.journal.evidence).toEqual([expect.objectContaining({ kind: 'shelf-check', subject: 'T7', result: 'present' })]);
    const record = loanRecord(verified, 'loans:17');
    expect(record).toMatchObject({ loanId: 'L-1017', itemCode: 'T-007', disposition: 'historical', returnState: 'closed-by-evidence', returnDate: null });
    expect(record.borrowerRef).not.toBe('M-0017');
    expect(record.borrowerRef ?? '').toBe('');
  }, 120_000);

  it.each(['a', 'b'] as const)('FP-2 accepts a deleted blank-branch catalogue row that shares an alias target code in profile %s', async (profile) => {
    const { verified } = await verifyGenuine(profile, {
      tables: { catalogue: (table) => { setField(table, 31, 'TOOLNO', 'T-023'); setField(table, 31, 'BRANCH', ''); } },
      journal: (base) => reviewed(base, { wrongAlias: true }),
    });
    // The loan is aliased onto T-023, but its raw item is T7, so the deleted row stays unreferenced and the exclusion policy covers it.
    expect(loanRecord(verified, 'loans:17')).toMatchObject({ loanId: 'L-1017', itemCode: 'T-023' });
    expect(catalogueRecord(verified, 'catalogue:31')).toMatchObject({ itemCode: 'T-023', sourceDeleted: true, disposition: 'excluded' });
    expect(catalogueRecord(verified, 'catalogue:31').branch ?? '').toBe('');
    expect(catalogueRecord(verified, 'catalogue:23')).toMatchObject({ itemCode: 'T-023', sourceDeleted: false });
    const issues = verified.records.exceptions.flatMap((entry) => entry.kind === 'issue' && entry.rows.includes('catalogue:31') ? [entry] : []);
    expect(issues.map(({ code }) => code)).toContain('DELETED_ROW');
    expect(issues.map(({ code }) => code)).not.toContain('VALUE_UNKNOWN');
  }, 120_000);

  it.each(['a', 'b'] as const)('FP-3 accepts an alias onto a code with two live catalogue rows in profile %s', async (profile) => {
    const { verified } = await verifyGenuine(profile, {
      tables: { catalogue: (table) => setField(table, 30, 'TOOLNO', 'T-023') },
      journal: (base) => reviewed(base, { wrongAlias: true }),
    });
    expect(catalogueRecord(verified, 'catalogue:23')).toMatchObject({ itemCode: 'T-023', sourceDeleted: false });
    expect(catalogueRecord(verified, 'catalogue:30')).toMatchObject({ itemCode: 'T-023', sourceDeleted: false });
    expect(loanRecord(verified, 'loans:17')).toMatchObject({ loanId: 'L-1017', itemCode: 'T-023' });
    expect(verified.records.exceptions).toContainEqual(expect.objectContaining({
      kind: 'issue', code: 'ITEM_ALIAS', subject: 'L-1017', state: 'resolved', rows: ['loans:17'] }));
  }, 120_000);
});
