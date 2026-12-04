import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import { adaptDbf } from '../../src/formats/adapter.ts';
import { decodeFieldText, declaredCodePage } from '../../src/formats/codepages/index.ts';

const profiles = ['profile-a', 'profile-b'] as const;
const cases = ['N1','N2a','N2b','N2c','N3','N4a','N4b','N4c','N5','N6','N7','N8a','N8b'] as const;
const fixtureRoot = new URL('../../fixtures/', import.meta.url);
const goldenDir = (profile: string) => `golden/cedar-street/${profile}`;
const read = (path: string) => readFileSync(new URL(path, fixtureRoot));
const json = <T>(path: string): T => JSON.parse(read(path).toString('utf8')) as T;
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

type Diagnostics = { code: string; start: number; ordinal?: number; field?: string }[];
type Coverage = { declaredRows: number; observedRows: number; unreadTailBytes: number; beyondDeclared: number; missingRows: number; eofMarker: string; truncatedOrdinal?: number };
type GoldenField = { start: number; length: number; rawHex: string; state?: string; system?: boolean; value?: string; expectedMappedText?: string; memo?: { block: number; payloadStart: number; payloadLength: number; expectedText: string } };
type Golden = {
  profileId: string;
  sources: Record<string, {
    version: number; lastUpdate: string; headerLength: number; recordLength: number; codePageMark: number; memoTableFlag: number;
    fields: { name: string; type: string; offset: number; length: number; flags: number }[];
    coverage: Coverage; diagnostics: Diagnostics;
    rows: { ordinal: number; start: number; length: number; deletionByte: number; fields: Record<string, GoldenField> }[];
  }>;
};
type Negative = { source: 'TOOLS.DBF' | 'LOANS.DBF'; coverage: Coverage; diagnostics: Diagnostics; changes: {
  memoPairing?: string; memoMissingOrdinals?: number[]; differentMemoOrdinals?: number[]; deletedOrdinal?: number;
  returnStates?: Record<number, string>;
} };

function run(dir: string, source: string, profile: string) {
  const bytes = read(`${dir}/${source}`);
  const role = source === 'TOOLS.DBF' ? 'catalogue' : 'loans';
  const kind = profile === 'profile-a' ? 'dbt' : 'fpt';
  const companionPath = `${dir}/${source.replace('DBF', kind.toUpperCase())}`;
  const memoBytes = existsSync(new URL(companionPath, fixtureRoot)) ? read(companionPath) : undefined;
  const memo = memoBytes ? { bytes: memoBytes, sourceSha256: hash(memoBytes), kind } as const : undefined;
  return adaptDbf({ bytes, sourceSha256: hash(bytes), role, memo });
}

function diagnostics(result: ReturnType<typeof run>) {
  const projected = result.diagnostics.map((d) => ({
    code: d.code, start: d.locator.byteRange.start,
    ...(d.locator.recordOrdinal === undefined ? {} : { ordinal: d.locator.recordOrdinal }),
    ...(d.locator.field === undefined ? {} : { field: d.locator.field }),
  }));
  const sort = (items: Diagnostics) => [...items].sort((a, b) => a.code.localeCompare(b.code) || a.start - b.start);
  return { projected, sort };
}

it.each(profiles)('reports a shared memo block without changing pairing in %s', (profile) => {
  const dir = goldenDir(profile);
  const original = run(dir, 'LOANS.DBF', profile);
  const donor = original.rows[6].fields.find((field) => field.memo)!;
  const recipientRow = original.rows[7];
  const recipient = recipientRow.fields.find((field) => field.field === donor.field)!;
  const bytes = Uint8Array.from(original.sourceBytes);
  bytes.set(donor.rawBytes, recipient.byteRange.start);
  const kind = profile === 'profile-a' ? 'dbt' : 'fpt';
  const memo = read(dir + '/LOANS.' + kind.toUpperCase());
  const result = adaptDbf({ bytes, role: 'loans', sourceSha256: hash(bytes), memo: { kind, bytes: memo, sourceSha256: hash(memo) } });
  expect(result.memo?.pairing).toBe('structurally-consistent');
  expect(result.diagnostics.filter(({ code }) => code === 'MEMO_BLOCK_SHARED')).toEqual([
    expect.objectContaining({ locator: expect.objectContaining({ recordOrdinal: recipientRow.ordinal, byteRange: recipient.byteRange }) }),
  ]);
  expect(result.rows[7].fields.find((field) => field.field === donor.field)).toMatchObject({
    state: 'memo-unverified', memo: { block: donor.memo!.block, bytes: donor.memo!.bytes,
      locator: { recordOrdinal: recipientRow.ordinal } },
  });
});

describe.each(profiles)('%s fixture corpus', (profile) => {
  const dir = goldenDir(profile);
  const golden = json<Golden>(`${dir}/expected-adapter.json`);
  for (const [source, table] of Object.entries(golden.sources)) {
    it(`matches every field and locator in ${source}`, () => {
      const actual = run(dir, source, profile);
      const page = profile === 'profile-a' ? 'cp850' : 'windows-1252';
      expect(actual.profileId).toBe(golden.profileId);
      expect(actual.header).toMatchObject({
        version: table.version, lastUpdate: table.lastUpdate, headerLength: table.headerLength,
        recordLength: table.recordLength, codePageMark: table.codePageMark,
        tableFlags: table.memoTableFlag,
      });
      expect(actual.fields).toHaveLength(table.fields.length);
      table.fields.forEach((field, index) => expect(actual.fields[index]).toMatchObject(field));
      expect(actual.coverage).toMatchObject(table.coverage);
      expect(actual.memo?.pairing).toBe('structurally-consistent');
      const { projected, sort } = diagnostics(actual);
      expect(sort(projected)).toEqual(sort(table.diagnostics));
      expect(actual.rows).toHaveLength(table.rows.length);
      for (const [index, row] of table.rows.entries()) {
        const found = actual.rows[index];
        expect(found).toMatchObject({
          ordinal: row.ordinal, deletionByte: row.deletionByte, deleted: row.deletionByte === 42,
          byteRange: { start: row.start, length: row.length },
        });
        for (const [name, field] of Object.entries(row.fields)) {
          const observed = found.fields.find((candidate) => candidate.field === name);
          expect(observed?.byteRange, name).toEqual({ start: field.start, length: field.length });
          expect(Buffer.from(observed!.rawBytes).toString('hex'), name).toBe(field.rawHex);
          if (field.system) {
            expect(observed?.system).toBe(true);
            continue;
          }
          expect(observed?.state, name).toBe(field.state);
          expect(observed?.value, name).toBe(field.value);
          if (field.expectedMappedText) {
            expect(decodeFieldText(observed!.rawBytes, page, true)).toBe(field.expectedMappedText);
          }
          if (field.memo) {
            expect(observed?.memo?.locator).toMatchObject({
              sourceSha256: actual.memo!.sourceSha256,
              byteRange: { start: field.memo.payloadStart, length: field.memo.payloadLength },
            });
            expect(observed?.memo?.block).toBe(field.memo.block);
            expect(decodeFieldText(observed!.memo!.bytes, page)).toBe(field.memo.expectedText);
          }
        }
      }
    });
  }

  it.each(cases)('accounts for %s with the expected diagnostics', (name) => {
    const caseDir = `negative/${name}/${profile}`;
    const table = json<Negative>(`${caseDir}/expected-adapter.json`);
    const actual = run(caseDir, table.source, profile);
    expect(actual.coverage).toMatchObject(table.coverage);
    const { projected, sort } = diagnostics(actual);
    expect(sort(projected)).toEqual(sort(table.diagnostics));
    if (table.changes.memoPairing) expect(actual.memo?.pairing).toBe(table.changes.memoPairing);
    if (table.changes.memoMissingOrdinals) {
      expect(actual.rows.filter((row) => row.fields.some((f) => f.state === 'memo-missing')).map((row) => row.ordinal))
        .toEqual(table.changes.memoMissingOrdinals);
    }
    if (table.changes.differentMemoOrdinals) {
      expect(actual.rows.filter((row) => row.fields.some((f) => f.memo && decodeFieldText(f.memo.bytes, 'cp850').startsWith('Birch Lane'))).map((row) => row.ordinal))
        .toEqual(table.changes.differentMemoOrdinals);
    }
    if (table.changes.deletedOrdinal) expect(actual.rows[table.changes.deletedOrdinal - 1].deleted).toBe(true);
    for (const [ordinal, value] of Object.entries(table.changes.returnStates ?? {})) {
      expect(actual.rows[Number(ordinal) - 1].fields.find((field) => field.field === 'DATEIN')?.state).toBe(value);
    }
  });

  it('accounts for every byte across seeded truncations and declared count edits', () => {
    const data = read(`${dir}/LOANS.DBF`);
    fc.assert(fc.property(
      fc.integer({ min: 0, max: data.length }),
      fc.oneof(fc.nat({ max: 100 }), fc.constant(0xffff_ffff)),
      (length, count) => {
        const bytes = Uint8Array.from(data.subarray(0, length));
        if (length >= 8) new DataView(bytes.buffer).setUint32(4, count, true);
        const { coverage: c, header, rows } = adaptDbf({ bytes, sourceSha256: 'test', role: 'loans' });
        expect(c.headerBytes + rows.length * header.recordLength + c.unreadTailBytes + Number(c.eofMarker === 'present')).toBe(length);
        expect(rows.length).toBe(c.observedRows);
        expect(c.beyondDeclared).toBe(Math.max(0, rows.length - c.declaredRows));
        expect(c.missingRows).toBe(Math.max(0, c.declaredRows - rows.length));
      },
    ), { seed: 20261126, numRuns: 150 });
  });
});

it('keeps source bytes and code pages explicit', () => {
  const byte = Uint8Array.of(0x9b);
  expect(decodeFieldText(byte, 'cp437')).toBe('¢');
  expect(decodeFieldText(byte, 'cp850')).toBe('ø');
  expect(declaredCodePage(0)).toBeUndefined();
  expect(declaredCodePage(3)).toBe('windows-1252');
  expect(declaredCodePage(0x65)).toBe('ibm866');
  expect(declaredCodePage(0xc8)).toBe('windows-1250');
});

it('N11a preserves separate CODEPAGE_UNDECLARED and CODEPAGE_UNSUPPORTED diagnostics with high-byte data', () => {
  const loans = Uint8Array.from(read('golden/cedar-street/profile-a/LOANS.DBF'));
  const memo = Uint8Array.from(read('golden/cedar-street/profile-a/LOANS.DBT'));

  const baseline = adaptDbf({ bytes: loans, sourceSha256: 'test', role: 'loans' });
  const highBitOffset = baseline.coverage.headerBytes + 1;

  const undeclared = Uint8Array.from(loans);
  undeclared[29] = 0x00;
  undeclared[highBitOffset] = 0xe9;
  const resUndeclared = adaptDbf({
    bytes: undeclared, sourceSha256: 'test', role: 'loans',
    memo: { kind: 'dbt', sourceSha256: 'memo', bytes: memo },
  });
  expect(resUndeclared.diagnostics.map((d) => d.code)).toContain('CODEPAGE_UNDECLARED');
  expect(resUndeclared.diagnostics.map((d) => d.code)).not.toContain('CODEPAGE_UNSUPPORTED');

  const unsupported = Uint8Array.from(loans);
  unsupported[29] = 0x64;
  unsupported[highBitOffset] = 0xe9;
  const resUnsupported = adaptDbf({
    bytes: unsupported, sourceSha256: 'test', role: 'loans',
    memo: { kind: 'dbt', sourceSha256: 'memo', bytes: memo },
  });
  expect(resUnsupported.diagnostics.map((d) => d.code)).toContain('CODEPAGE_UNSUPPORTED');
  expect(resUnsupported.diagnostics.map((d) => d.code)).not.toContain('CODEPAGE_UNDECLARED');
});

it.each([0, 0x1a])('N23/R20 leaves a padding-only tail unread after EOF (byte %s)', (padding) => {
  const loans = read('golden/cedar-street/profile-a/LOANS.DBF');
  const padded = new Uint8Array(loans.length + 128);
  padded.set(loans);
  padded.fill(padding, loans.length);
  const resPadded = adaptDbf({ bytes: padded, sourceSha256: 'test', role: 'loans' });
  expect(resPadded.coverage.eofMarker).toBe('present');
  expect(resPadded.coverage.unreadTailBytes).toBeGreaterThanOrEqual(128);
  expect(resPadded.diagnostics.map((d) => d.code)).not.toContain('RECORD_AFTER_EOF');

  const trailingRecord = new Uint8Array(loans.length + 128);
  trailingRecord.set(loans);
  trailingRecord[loans.length] = 0x20;
  const resTrailing = adaptDbf({ bytes: trailingRecord, sourceSha256: 'test', role: 'loans' });
  expect(resTrailing.diagnostics.map((d) => d.code)).toContain('RECORD_AFTER_EOF');
});
