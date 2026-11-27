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
  expect(openMemo('dbt', data, 3).read(1)).toMatchObject({ status: 'invalid', code: 'MEMO_TERMINATOR_ABSENT' });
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
  expect(openMemo('fpt', data, 2).read(firstBlock)).toMatchObject({ status: 'invalid', code: 'MEMO_BLOCK_INVALID' });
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
