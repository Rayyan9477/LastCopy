import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

import { adaptDbf } from '../../src/formats/adapter.ts';
import { decodeFieldText, declaredCodePage } from '../../src/formats/codepages/index.ts';
import { openMemo } from '../../src/formats/memo.ts';
import { decodeScalar } from '../../src/formats/scalars.ts';

const relative = new URL('./reference/', import.meta.url);
const golden = new URL('../../fixtures/golden/cedar-street/profile-a/LOANS.DBF', import.meta.url);

it.each(['cp437', 'cp850'])('matches all %s bytes against the vendor reference table', (page) => {
  const text = readFileSync(new URL(`${page.toUpperCase()}.TXT`, relative), 'ascii');
  const mappings = [...text.matchAll(/^0x([0-9a-fA-F]{2})\s+0x([0-9a-fA-F]{4})/gmu)];
  expect(mappings).toHaveLength(256);
  const bytes = Uint8Array.from(mappings.map(([, byte]) => Number.parseInt(byte, 16)));
  const decoded = String.fromCodePoint(...mappings.map(([,, codepoint]) => Number.parseInt(codepoint, 16)));
  expect(decodeFieldText(bytes, page)).toBe(decoded);
});

it('uses real browser decoder labels and leaves undocumented marks unresolved', () => {
  const supported = [
    [0x03, 'f8', 'ø'], [0x04, '8e', 'é'], [0x65, '9f', 'Я'], [0x78, 'a4a4', '中'],
    [0x79, 'c7d1', '한'], [0x7a, 'd6d0', '中'], [0x7b, '93fa', '日'], [0x7c, 'a1', 'ก'],
    [0x7d, 'e0', 'א'], [0x7e, 'd4', 'ش'], [0x96, '9f', 'Я'], [0xc8, 'a3', 'Ł'],
    [0xc9, 'df', 'Я'], [0xca, 'f0', 'ğ'], [0xcb, 'd9', 'Ω'],
  ] as const;
  for (const [mark, bytes, text] of supported) {
    const page = declaredCodePage(mark);
    expect(page, `mark ${mark.toString(16)}`).toBeDefined();
    expect(decodeFieldText(Buffer.from(bytes, 'hex'), page!), page).toBe(text);
  }
  for (const mark of [0, 0x64, 0x97, 0xcc, 0xff]) expect(declaredCodePage(mark)).toBeUndefined();
});

it('recognizes a DBT terminator immediately after the configured payload cap', () => {
  const data = new Uint8Array(518);
  data[0] = 2;
  data.set([65, 66, 67, 68, 0x1a, 0x1a], 512);
  expect(openMemo('dbt', data, 4).read(1)).toMatchObject({
    status: 'read', byteStart: 512, bytes: Uint8Array.of(65, 66, 67, 68), terminatorBytes: 2,
  });
  // At the cap with unread bytes remaining, the scan cannot tell: limited, not malformed.
  expect(openMemo('dbt', data, 3).read(1)).toMatchObject({ status: 'limited', code: 'MEMO_PAYLOAD_LIMITED' });
  expect(openMemo('dbt', data, 3).read(1)).not.toHaveProperty('bytes');
  expect(openMemo('dbt', data, 4).read(2)).toMatchObject({ status: 'invalid', code: 'MEMO_POINTER_OUT_OF_RANGE' });
});

it.each([1, 64, 128])('reads FPT with block size %i and a nonzero backing offset', (blockSize) => {
  const raw = new Uint8Array(528);
  const data = raw.subarray(5);
  const view = new DataView(raw.buffer, 5);
  const firstBlock = 512 / blockSize;
  view.setUint32(0, firstBlock + Math.ceil(11 / blockSize));
  view.setUint16(6, blockSize);
  view.setUint32(512, 1);
  view.setUint32(516, 3);
  data.set([65, 66, 67], 520);
  expect(openMemo('fpt', data, 3).read(firstBlock)).toMatchObject({
    status: 'read', byteStart: 520, bytes: Uint8Array.of(65, 66, 67),
  });
  expect(openMemo('fpt', data, 2).read(firstBlock)).toMatchObject({ status: 'limited', code: 'MEMO_PAYLOAD_LIMITED' });
  expect(openMemo('fpt', data, 3).read(firstBlock - 1)).toMatchObject({ status: 'invalid', code: 'MEMO_POINTER_OUT_OF_RANGE' });
});

it('retains deleted and malformed records with embedded EOF-like payload bytes', () => {
  const bytes = Uint8Array.from(readFileSync(golden));
  const view = new DataView(bytes.buffer);
  const start = view.getUint16(8, true);
  bytes[start] = 0x2a;
  bytes[start + 4] = 0x1a;
  bytes[start + view.getUint16(10, true)] = 0x00;
  const result = adaptDbf({ bytes, role: 'loans', sourceSha256: 'fixture-bytes' });
  expect(result.rows).toHaveLength(24);
  expect(result.rows[0].deleted).toBe(true);
  expect(result.rows[1].deleted).toBeNull();
  expect(result.diagnostics).toContainEqual(expect.objectContaining({
    code: 'INVALID_DELETION_BYTE', locator: expect.objectContaining({ recordOrdinal: 2 }),
  }));
});

// C6/C7: memo pointer and payload-cap behavior.
const dbtData = (payloadBytes: number, terminated: boolean, extra = 0) => {
  // Block 1 starts at 512; header next-free covers the whole file.
  const data = new Uint8Array(512 + payloadBytes + (terminated ? 1 : 0) + extra);
  new DataView(data.buffer).setUint32(0, Math.ceil(data.length / 512), true);
  data.fill(0x41, 512, 512 + payloadBytes);
  if (terminated) data[512 + payloadBytes] = 0x1a;
  return data;
};
const fptData = (payloadBytes: number, declared: number, blockSize = 64, type = 1) => {
  const data = new Uint8Array(512 + 8 + payloadBytes);
  const view = new DataView(data.buffer);
  view.setUint32(0, Math.ceil(data.length / blockSize));
  view.setUint16(6, blockSize);
  view.setUint32(512, type);
  view.setUint32(516, declared);
  data.fill(0x41, 520);
  return { data, block: 512 / blockSize };
};

it('reads a DBT memo of exactly the cap and limits one byte over it when more source remains', () => {
  const exact = dbtData(64 * 1024, true);
  expect(openMemo('dbt', exact, 64 * 1024).read(1)).toMatchObject({ status: 'read', terminatorBytes: 1 });
  const over = dbtData(64 * 1024 + 1, true);
  expect(openMemo('dbt', over, 64 * 1024).read(1)).toEqual({
    status: 'limited', code: 'MEMO_PAYLOAD_LIMITED', detail: expect.any(String),
  });
});

it('limits a valid oversize DBT and an unterminated DBT with unsearched bytes, without payload or position', () => {
  for (const data of [dbtData(70_000, true), dbtData(70_000, false)]) {
    const result = openMemo('dbt', data, 64 * 1024).read(1);
    expect(result).toMatchObject({ status: 'limited', code: 'MEMO_PAYLOAD_LIMITED' });
    expect(result).not.toHaveProperty('bytes');
    expect(result).not.toHaveProperty('byteStart');
  }
  // Raising the cap reads the same valid memo.
  expect(openMemo('dbt', dbtData(70_000, true), 70_000).read(1)).toMatchObject({ status: 'read', byteStart: 512 });
});

it('keeps a small unterminated DBT malformed when every available byte was searched', () => {
  expect(openMemo('dbt', dbtData(10, false), 64 * 1024).read(1)).toMatchObject({
    status: 'invalid', code: 'MEMO_TERMINATOR_ABSENT',
  });
  // Cap 4 plus the terminator slot covers all 5 available bytes, so nothing is left unread.
  expect(openMemo('dbt', dbtData(5, false), 4).read(1)).toMatchObject({ status: 'invalid', code: 'MEMO_TERMINATOR_ABSENT' });
  expect(openMemo('dbt', dbtData(6, false), 4).read(1)).toMatchObject({ status: 'limited' });
});

it('limits a physically contained oversize FPT payload and rejects truncated or mistyped blocks first', () => {
  const contained = fptData(70_000, 70_000);
  const limited = openMemo('fpt', contained.data, 64 * 1024).read(contained.block);
  expect(limited).toMatchObject({ status: 'limited', code: 'MEMO_PAYLOAD_LIMITED' });
  expect(limited).not.toHaveProperty('bytes');
  expect(openMemo('fpt', contained.data, 70_000).read(contained.block)).toMatchObject({ status: 'read' });

  const truncated = fptData(100, 70_000);
  expect(openMemo('fpt', truncated.data, 64 * 1024).read(truncated.block)).toMatchObject({
    status: 'invalid', code: 'MEMO_BLOCK_INVALID',
  });
  const wrongType = fptData(70_000, 70_000, 64, 2);
  expect(openMemo('fpt', wrongType.data, 64 * 1024).read(wrongType.block)).toMatchObject({
    status: 'invalid', code: 'MEMO_BLOCK_INVALID',
  });
});

const profileA = new URL('../../fixtures/golden/cedar-street/profile-a/', import.meta.url);
const profileB = new URL('../../fixtures/golden/cedar-street/profile-b/', import.meta.url);
const memoField = (result: ReturnType<typeof adaptDbf>) => result.fields.find((field) => field.type === 'M' && field.supported)!;

it('reads a NUL-filled dBASE memo pointer as blank and keeps mixed NUL bytes malformed', () => {
  const memo = { kind: 'dbt' as const, sourceSha256: 'memo', bytes: Uint8Array.from(readFileSync(new URL('LOANS.DBT', profileA))) };
  const original = Uint8Array.from(readFileSync(new URL('LOANS.DBF', profileA)));
  const baseline = adaptDbf({ bytes: original, role: 'loans', sourceSha256: 'table', memo });
  const field = memoField(baseline);
  expect(field.length).toBe(10);
  expect(baseline.memo?.pairing).toBe('structurally-consistent');
  const start = baseline.rows[0].byteRange.start + field.offset;
  const index = baseline.fields.indexOf(field);

  const nul = Uint8Array.from(original);
  nul.fill(0, start, start + 10);
  const blank = adaptDbf({ bytes: nul, role: 'loans', sourceSha256: 'table', memo });
  expect(blank.rows[0].fields[index]).toMatchObject({ state: 'blank' });
  expect(blank.rows[0].fields[index].diagnosticCodes).toBeUndefined();
  expect(blank.memo?.pairing).toBe('structurally-consistent');
  expect(blank.diagnostics).toEqual(baseline.diagnostics.filter((d) => !(d.locator.recordOrdinal === 1 && d.locator.field === field.name)));

  const mixed = Uint8Array.from(original);
  mixed.fill(0, start, start + 9);
  mixed[start + 9] = 0x20;
  const malformed = adaptDbf({ bytes: mixed, role: 'loans', sourceSha256: 'table', memo });
  expect(malformed.rows[0].fields[index]).toMatchObject({ state: 'malformed', diagnosticCodes: ['VALUE_MALFORMED'] });
  expect(malformed.memo?.pairing).toBe('inconsistent');
});

it('keeps the raw pointer of a limited dBASE memo, retains no citation and leaves pairing alone', () => {
  const memo = { kind: 'dbt' as const, sourceSha256: 'memo', bytes: Uint8Array.from(readFileSync(new URL('LOANS.DBT', profileA))) };
  const bytes = Uint8Array.from(readFileSync(new URL('LOANS.DBF', profileA)));
  const baseline = adaptDbf({ bytes, role: 'loans', sourceSha256: 'table', memo });
  const index = baseline.fields.indexOf(memoField(baseline));
  const read = baseline.rows.filter((row) => row.fields[index].state === 'memo-unverified');
  expect(read.length).toBeGreaterThan(0);

  const limited = adaptDbf({ bytes, role: 'loans', sourceSha256: 'table', memo, limits: { maxMemoBytes: 1 } });
  expect(limited.memo?.pairing).toBe('structurally-consistent');
  for (const row of read) {
    const field = limited.rows[row.ordinal - 1].fields[index];
    expect(field.state).toBe('memo-limited');
    expect(field.diagnosticCodes).toEqual(['MEMO_PAYLOAD_LIMITED']);
    expect(field.memo).toBeUndefined();
    expect(Array.from(field.rawBytes)).toEqual(Array.from(row.fields[index].rawBytes));
    expect(limited.diagnostics).toContainEqual(expect.objectContaining({
      code: 'MEMO_PAYLOAD_LIMITED',
      locator: expect.objectContaining({ role: 'loans', recordOrdinal: row.ordinal, byteRange: field.byteRange }),
    }));
  }
});

it('limits an oversize FPT memo row, keeps other rows usable and still flips pairing on a corrupt pointer', () => {
  const table = Uint8Array.from(readFileSync(new URL('LOANS.DBF', profileB)));
  const fpt = Uint8Array.from(readFileSync(new URL('LOANS.FPT', profileB)));
  const baseline = adaptDbf({ bytes: table, role: 'loans', sourceSha256: 'table', memo: { kind: 'fpt', sourceSha256: 'memo', bytes: fpt } });
  const index = baseline.fields.indexOf(memoField(baseline));
  const blockSize = new DataView(fpt.buffer).getUint16(6, false);
  const start = Math.ceil(fpt.length / blockSize) * blockSize;
  const grown = new Uint8Array(start + 8 + 70_000);
  grown.set(fpt);
  const view = new DataView(grown.buffer);
  view.setUint32(0, Math.ceil(grown.length / blockSize));
  view.setUint32(start, 1);
  view.setUint32(start + 4, 70_000);
  grown.fill(0x41, start + 8);

  const edited = Uint8Array.from(table);
  const pointerAt = (row: number) => baseline.rows[row].byteRange.start + memoField(baseline).offset;
  new DataView(edited.buffer).setUint32(pointerAt(0), start / blockSize, true);
  const memo = { kind: 'fpt' as const, sourceSha256: 'memo', bytes: grown };
  const result = adaptDbf({ bytes: edited, role: 'loans', sourceSha256: 'table', memo });

  expect(result.rows[0].fields[index]).toMatchObject({ state: 'memo-limited', diagnosticCodes: ['MEMO_PAYLOAD_LIMITED'] });
  expect(result.rows[0].fields[index].memo).toBeUndefined();
  expect(result.memo?.pairing).toBe('structurally-consistent');
  for (let row = 1; row < baseline.rows.length; row += 1) {
    expect(result.rows[row].fields[index].state).toBe(baseline.rows[row].fields[index].state);
  }

  const corrupt = Uint8Array.from(edited);
  new DataView(corrupt.buffer).setUint32(pointerAt(1), 0xffffffff, true);
  const flipped = adaptDbf({ bytes: corrupt, role: 'loans', sourceSha256: 'table', memo });
  expect(flipped.rows[0].fields[index].state).toBe('memo-limited');
  expect(flipped.memo?.pairing).toBe('inconsistent');
});

it('bounds field allocations independently of bytes and row count', () => {
  const bytes = readFileSync(golden);
  expect(() => adaptDbf({
    bytes, role: 'loans', sourceSha256: 'test', limits: { maxFieldObservations: 167 },
  })).toThrow(/field observation limit/u);
});

it('preserves numeric decimal precision and bounds exponent expansion', () => {
  const field = { name: 'COST', type: 'F', offset: 1, length: 8, decimals: 2, flags: 0, supported: true, system: false, descriptorStart: 32 };
  expect(decodeScalar(field, Buffer.from(' -12.340'))).toEqual({ state: 'value', value: '-12.340' });
  expect(decodeScalar(field, Buffer.from('7.8e-05'))).toEqual({ state: 'value', value: '0.000078' });
  expect(decodeScalar(field, Buffer.from('1e99999'))).toEqual({ state: 'malformed' });
});

it('keeps high-bit VFP memo pointers unsigned in bound diagnostics', () => {
  const profile = new URL('../../fixtures/golden/cedar-street/profile-b/', import.meta.url);
  const bytes = Uint8Array.from(readFileSync(new URL('LOANS.DBF', profile)));
  const view = new DataView(bytes.buffer);
  view.setUint32(view.getUint16(8, true) + 53, 0xffffffff, true);
  const memo = { kind: 'fpt' as const, sourceSha256: 'memo', bytes: readFileSync(new URL('LOANS.FPT', profile)) };
  const result = adaptDbf({ bytes, role: 'loans', sourceSha256: 'table', memo });
  expect(result.diagnostics).toContainEqual(expect.objectContaining({
    code: 'MEMO_POINTER_OUT_OF_RANGE', detail: expect.stringContaining('4294967295'),
  }));
  expect(result.rows).toHaveLength(24);
});
