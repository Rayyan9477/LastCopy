import { describe, expect, it } from 'vitest';
import fc from 'fast-check';

import { adaptDbf } from '../../src/formats/adapter.ts';
import { decodeScalar } from '../../src/formats/scalars.ts';

// Feature: archive-boundary-followup. Authored by Kiro; not executed by Kiro. Codex runs this file.
// Every input is built in memory. Nothing here reads fixtures.

const seed = { seed: 20261126, numRuns: 150 };
const headerFaultDetail = 'The header length does not locate a complete descriptor area and terminator.';

interface FieldSpec { name: string; type: string; length: number; flags?: number }
type Cell = string | number[];
interface BuildOptions {
  fields: FieldSpec[];
  rows?: Cell[][];
  visual?: boolean;
  version?: number;
  pad?: number[];
  tail?: number[];
  declared?: number;
  recordLength?: number;
}

const bytesOf = (cell: Cell, length: number): number[] => {
  const raw = typeof cell === 'string' ? [...cell].map((c) => c.charCodeAt(0)) : cell;
  return Array.from({ length }, (_, i) => raw[i] ?? 0x20);
};

const defaultFields: FieldSpec[] = [{ name: 'NAME', type: 'C', length: 5 }, { name: 'QTY', type: 'N', length: 3 }];
const defaultRows: Cell[][] = [['AB', '  1'], ['CD', ' 22']];
const recordWidth = (fields: FieldSpec[]) => 1 + fields.reduce((sum, f) => sum + f.length, 0);

function build(options: BuildOptions): Uint8Array {
  const { fields, rows = [], visual = false, pad = [], tail = [0x1a] } = options;
  const version = options.version ?? (visual ? 0x30 : 0x03);
  const width = recordWidth(fields);
  const terminatorAt = 32 + 32 * fields.length;
  const headerLength = terminatorAt + 1 + (visual ? 263 : 0) + pad.length;
  const out = new Uint8Array(headerLength + rows.length * width + tail.length);
  const view = new DataView(out.buffer);
  out[0] = version;
  out[1] = 126;
  out[2] = 1;
  out[3] = 1;
  view.setUint32(4, options.declared ?? rows.length, true);
  view.setUint16(8, headerLength, true);
  view.setUint16(10, options.recordLength ?? width, true);
  out[29] = visual ? 3 : 0;
  let offset = 1;
  fields.forEach((field, index) => {
    const at = 32 + 32 * index;
    [...field.name].forEach((c, i) => { out[at + i] = c.charCodeAt(0); });
    out[at + 11] = field.type.charCodeAt(0);
    if (visual) view.setUint32(at + 12, offset, true);
    out[at + 16] = field.length;
    if (visual) out[at + 18] = field.flags ?? 0;
    offset += field.length;
  });
  out[terminatorAt] = 0x0d;
  pad.forEach((b, i) => { out[terminatorAt + 1 + (visual ? 263 : 0) + i] = b; });
  rows.forEach((row, r) => {
    const start = headerLength + r * width;
    out[start] = 0x20;
    let at = start + 1;
    fields.forEach((field, i) => {
      out.set(bytesOf(row[i] ?? '', field.length), at);
      at += field.length;
    });
  });
  out.set(tail, headerLength + rows.length * width);
  return out;
}

const read = (bytes: Uint8Array) => adaptDbf({ bytes, role: 'loans', sourceSha256: 'capabilities-test' });
const codes = (result: ReturnType<typeof read>) => result.diagnostics.map((d) => d.code);
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const identity = (result: ReturnType<typeof read>, length: number) =>
  result.coverage.headerBytes + result.rows.length * result.header.recordLength
  + result.coverage.unreadTailBytes + Number(result.coverage.eofMarker === 'present') === length;

function expectHeaderFault(bytes: Uint8Array) {
  const result = read(bytes);
  expect(result.diagnostics[0]).toMatchObject({
    code: 'HEADER_INVALID', detail: headerFaultDetail,
    locator: { byteRange: { start: 8, length: 2 } },
  });
  expect(result.rows).toHaveLength(0);
}

const textArb = fc.array(fc.constantFrom(...'ABC XYZ'), { maxLength: 5 }).map((a) => a.join(''));
const rowsArb = fc.array(
  fc.tuple(textArb, fc.integer({ min: 0, max: 999 }).map((n) => String(n).padStart(3))),
  { maxLength: 5 },
).map((rows) => rows.map(([name, qty]) => [name, qty] as Cell[]));

// ---------------------------------------------------------------- R1 (C5)

describe('R1 C5 padded header', () => {
  it('R1 C5 accepts a single NUL after an aligned terminator', () => {
    const plain = read(build({ fields: defaultFields, rows: defaultRows }));
    const bytes = build({ fields: defaultFields, rows: defaultRows, pad: [0] });
    const padded = read(bytes);
    expect(codes(padded)).not.toContain('HEADER_INVALID');
    expect(padded.fields.map((f) => [f.name, f.type, f.length, f.offset]))
      .toEqual(plain.fields.map((f) => [f.name, f.type, f.length, f.offset]));
    expect(padded.header.headerLength).toBe(plain.header.headerLength + 1);
    expect(padded.rows[0].byteRange.start).toBe(padded.header.headerLength);
    expect(padded.coverage.headerBytes).toBe(padded.header.headerLength);
    expect(codes(padded)).toEqual(codes(plain));
  });

  it('R1 C5 rejects non-recognized terminator shapes with the existing fault', () => {
    const terminatorAt = 32 + 32 * defaultFields.length;
    expectHeaderFault(build({ fields: defaultFields, rows: defaultRows, pad: [0, 0] }));
    expectHeaderFault(build({ fields: defaultFields, rows: defaultRows, pad: [0x41] }));
    const misaligned = build({ fields: defaultFields, rows: defaultRows });
    new DataView(misaligned.buffer).setUint16(8, terminatorAt + 1 + 5, true);
    expectHeaderFault(misaligned);
    const badLast = build({ fields: defaultFields, rows: defaultRows, pad: [0] });
    badLast[terminatorAt] = 0x41;
    expectHeaderFault(badLast);
  });

  it('R1 C5 padded header keeps declared-length checks', () => {
    const pad = [0];
    const dupe = [{ name: 'NAME', type: 'C', length: 5 }, { name: 'name', type: 'C', length: 3 }];
    const empty = [{ name: '', type: 'C', length: 5 }];
    const zero = [{ name: 'NAME', type: 'C', length: 0 }];
    for (const fields of [dupe, empty, zero]) {
      expect(codes(read(build({ fields, pad }))), JSON.stringify(fields)).toContain('HEADER_INVALID');
    }
    expect(codes(read(build({ fields: defaultFields, pad, recordLength: 30 })))).toContain('HEADER_INVALID');
    const memo = [{ name: 'NOTE', type: 'M', length: 10 }];
    expect(codes(read(build({ fields: memo, pad, version: 0x03 })))).toContain('HEADER_INVALID');
  });

  it('R1 C5 standard header unchanged', () => {
    const result = read(build({ fields: defaultFields, rows: defaultRows }));
    expect(codes(result)).toEqual([]);
    expect(result.coverage.headerBytes).toBe(32 + 32 * 2 + 1);
    expect(result.fields.map((f) => f.name)).toEqual(['NAME', 'QTY']);
    expect(result.rows).toHaveLength(2);
  });

  it('R1 C5 Profile B rejects a NUL pad', () => {
    const plain = read(build({ fields: defaultFields, rows: defaultRows, visual: true }));
    expect(codes(plain)).not.toContain('HEADER_INVALID');
    expectHeaderFault(build({ fields: defaultFields, rows: defaultRows, visual: true, pad: [0] }));
  });

  it('R1 C5 Property 1: padded header round-trips to the unpadded observations', () => {
    // Feature: archive-boundary-followup, Property 1: Padded_Header round-trips to the unpadded table's observations
    fc.assert(fc.property(rowsArb, fc.nat({ max: 20 }), fc.option(fc.nat({ max: 8 }), { nil: undefined }), (rows, cut, declared) => {
      const plainFull = build({ fields: defaultFields, rows, declared });
      const paddedFull = build({ fields: defaultFields, rows, declared, pad: [0] });
      const k = Math.min(cut, rows.length * 9 + 1);
      const plain = read(plainFull.subarray(0, plainFull.length - k));
      const padded = read(paddedFull.subarray(0, paddedFull.length - k));
      expect(codes(padded)).toEqual(codes(plain));
      expect(padded.rows.map((r) => r.fields.map((f) => [f.state, f.value, hex(f.rawBytes)])))
        .toEqual(plain.rows.map((r) => r.fields.map((f) => [f.state, f.value, hex(f.rawBytes)])));
      padded.rows.forEach((r, i) => expect(r.byteRange.start).toBe(plain.rows[i].byteRange.start + 1));
      padded.diagnostics.forEach((d, i) => {
        if (d.locator.recordOrdinal !== undefined) {
          expect(d.locator.byteRange.start).toBe(plain.diagnostics[i].locator.byteRange.start + 1);
        }
      });
      expect(identity(plain, plainFull.length - k)).toBe(true);
      expect(identity(padded, paddedFull.length - k)).toBe(true);
    }), seed);
  });

  it('R1 C5 Property 2: only the two recognized Profile A terminator shapes are accepted', () => {
    // Feature: archive-boundary-followup, Property 2: Only the two recognized Profile_A terminator shapes are accepted
    const terminatorAt = 32 + 32 * defaultFields.length;
    const mutation = fc.oneof(
      fc.integer({ min: 2, max: 4 }).map((n) => ({ kind: 'nuls' as const, n })),
      fc.integer({ min: 1, max: 255 }).map((b) => ({ kind: 'pad' as const, b })),
      fc.oneof(fc.integer({ min: 2, max: 30 }), fc.integer({ min: -30, max: -1 })).map((k) => ({ kind: 'shift' as const, k })),
      fc.integer({ min: 0, max: 255 }).filter((b) => b !== 0x0d).map((b) => ({ kind: 'terminator' as const, b })),
    );
    fc.assert(fc.property(rowsArb, mutation, (rows, m) => {
      let bytes: Uint8Array;
      if (m.kind === 'nuls') bytes = build({ fields: defaultFields, rows, pad: Array(m.n).fill(0) });
      else if (m.kind === 'pad') bytes = build({ fields: defaultFields, rows, pad: [m.b] });
      else if (m.kind === 'shift') {
        bytes = build({ fields: defaultFields, rows });
        const view = new DataView(bytes.buffer);
        view.setUint16(8, view.getUint16(8, true) + m.k, true);
      } else {
        bytes = build({ fields: defaultFields, rows, pad: [0] });
        bytes[terminatorAt] = m.b;
      }
      expectHeaderFault(bytes);
    }), seed);
  });

  it('R1 C5 Property 3: Profile B never accepts a NUL-padded terminator', () => {
    // Feature: archive-boundary-followup, Property 3: Profile_B never accepts a NUL-padded terminator
    fc.assert(fc.property(rowsArb, fc.integer({ min: 1, max: 3 }), (rows, n) => {
      expectHeaderFault(build({ fields: defaultFields, rows, visual: true, pad: Array(n).fill(0) }));
    }), seed);
  });
});

// ---------------------------------------------------------------- R2 (C14a)

describe('R2 C14a record after EOF', () => {
  const width = recordWidth(defaultFields);
  const withTail = (extra: number[], rows: Cell[][] = defaultRows) =>
    build({ fields: defaultFields, rows, tail: [0x1a, ...extra] });
  const filler = (n: number, value = 0x41) => Array<number>(n).fill(value);

  it('R2 C14a raises RECORD_AFTER_EOF for exactly one record width after EOF', () => {
    const bytes = withTail(filler(width));
    const result = read(bytes);
    const found = result.diagnostics.filter((d) => d.code === 'RECORD_AFTER_EOF');
    expect(found).toHaveLength(1);
    expect(found[0].locator.byteRange).toEqual({ start: bytes.length - width, length: width });
    expect(found[0].locator.recordOrdinal).toBe(result.coverage.observedRows + 1);
    expect(found[0].locator.sourceSha256).toBe('capabilities-test');
    expect(found[0].locator.role).toBe('loans');
    expect(found[0].detail).toContain('whole record');
    expect(found[0].detail).toContain('remaining bytes');
  });

  it('R2 C14a does not raise RECORD_AFTER_EOF for recordLength - 1 bytes', () => {
    const result = read(withTail(filler(width - 1)));
    expect(codes(result)).not.toContain('RECORD_AFTER_EOF');
    expect(result.coverage.unreadTailBytes).toBe(width - 1);
  });

  it('R2 C14a second 0x1A inside the tail adds nothing', () => {
    const plain = read(withTail(filler(width)));
    const marked = read(withTail([...filler(3), 0x1a, ...filler(width - 4)]));
    expect(marked.rows).toHaveLength(plain.rows.length);
    expect(codes(marked)).toEqual(codes(plain));
    expect(marked.coverage.unreadTailBytes).toBe(width);
  });

  it('R2 C14a coverage shape unchanged', () => {
    const bytes = withTail(filler(width + 3));
    const result = read(bytes);
    expect(identity(result, bytes.length)).toBe(true);
    expect(result.rows).toHaveLength(result.coverage.observedRows);
    expect(result.coverage.unreadTailBytes).toBe(width + 3);
    expect(result.coverage.truncatedOrdinal).toBeUndefined();
  });

  it('R2 C14a absent EOF with partial tail keeps TRUNCATED_RECORD only', () => {
    const result = read(build({ fields: defaultFields, rows: defaultRows, tail: filler(4) }));
    expect(codes(result)).toContain('TRUNCATED_RECORD');
    expect(codes(result)).not.toContain('RECORD_AFTER_EOF');
  });

  it('R2 C14a unreadable table raises no RECORD_AFTER_EOF', () => {
    const badHeader = withTail(filler(width * 2));
    new DataView(badHeader.buffer).setUint16(8, 10, true);
    expect(codes(read(badHeader))).toEqual(['HEADER_INVALID']);
    const badVersion = withTail(filler(width * 2));
    badVersion[0] = 0x31;
    expect(codes(read(badVersion))).toEqual(['UNSUPPORTED_VERSION']);
  });

  it('R2 C14a Property 4: fires exactly at the whole-record threshold', () => {
    // Feature: archive-boundary-followup, Property 4: RECORD_AFTER_EOF fires exactly at the whole-record threshold
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 255 }), { maxLength: 40 }), (extra) => {
      const bytes = withTail(extra);
      const found = read(bytes).diagnostics.filter((d) => d.code === 'RECORD_AFTER_EOF');
      if (extra.length >= width) {
        expect(found).toHaveLength(1);
        expect(found[0].locator.byteRange).toEqual({ start: bytes.length - extra.length, length: extra.length });
        expect(found[0].locator.recordOrdinal).toBe(defaultRows.length + 1);
        expect(found[0].detail).toContain(`${Math.floor(extra.length / width)} whole record width`);
        expect(found[0].detail).toContain(`${extra.length % width} remaining bytes`);
      } else {
        expect(found).toHaveLength(0);
      }
    }), seed);
  });

  it('R2 C14a Property 5: coverage identity and shape are unaffected', () => {
    // Feature: archive-boundary-followup, Property 5: Coverage identity and shape are unaffected by the new diagnostic
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 255 }), { maxLength: 40 }), (extra) => {
      const bytes = withTail(extra);
      const result = read(bytes);
      expect(identity(result, bytes.length)).toBe(true);
      expect(result.rows).toHaveLength(defaultRows.length);
      expect(result.coverage.unreadTailBytes).toBe(extra.length);
      expect(result.coverage.truncatedOrdinal).toBeUndefined();
    }), seed);
  });

  it('R2 C14a Property 6: an absent EOF marker never raises RECORD_AFTER_EOF', () => {
    // Feature: archive-boundary-followup, Property 6: An absent EOF marker never raises RECORD_AFTER_EOF
    const notEof = fc.integer({ min: 0, max: 255 }).filter((b) => b !== 0x1a);
    fc.assert(fc.property(fc.array(notEof, { minLength: 1, maxLength: width - 1 }), (tail) => {
      const codesFound = codes(read(build({ fields: defaultFields, rows: defaultRows, tail })));
      expect(codesFound).toContain('TRUNCATED_RECORD');
      expect(codesFound).not.toContain('RECORD_AFTER_EOF');
    }), seed);
  });

  it('R2 C14a Property 7: an unreadable table never raises RECORD_AFTER_EOF', () => {
    // Feature: archive-boundary-followup, Property 7: An unreadable table never raises RECORD_AFTER_EOF
    const unreadable = fc.oneof(
      fc.integer({ min: 0, max: 31 }).map((headerLength) => ({ headerLength })),
      fc.constantFrom(0x00, 0x02, 0x31, 0x32, 0xf5).map((version) => ({ version })),
    );
    fc.assert(fc.property(unreadable, fc.array(fc.integer({ min: 0, max: 255 }), { maxLength: 40 }), (change, extra) => {
      const bytes = withTail(extra);
      if ('version' in change) bytes[0] = change.version;
      else new DataView(bytes.buffer).setUint16(8, change.headerLength, true);
      const found = codes(read(bytes));
      expect(found).toEqual(['version' in change ? 'UNSUPPORTED_VERSION' : 'HEADER_INVALID']);
    }), seed);
  });
});

// ---------------------------------------------------------------- R5 (C14b)

describe('R5 C14b leading plus in numeric fields', () => {
  const field = { name: 'X', type: 'N', offset: 1, length: 12, decimals: 0, flags: 0, supported: true, system: false, descriptorStart: 32 };
  const decode = (text: string) => decodeScalar(field, Buffer.from(text, 'latin1'));
  const value = (v: string) => ({ state: 'value', value: v });

  it('R5 C14b decodeScalar drops a redundant plus and keeps minus and zeros', () => {
    expect(decode('+5')).toEqual(value('5'));
    expect(decode('+5.50')).toEqual(value('5.50'));
    expect(decode('+5e0')).toEqual(value('5'));
    expect(decode('-5')).toEqual(value('-5'));
    expect(decode('-5e0')).toEqual(value('-5'));
    expect(decode(' -12.340')).toEqual(value('-12.340'));
    expect(decode('7.8e-05')).toEqual(value('0.000078'));
    expect(decode('+007.500')).toEqual(value('007.500'));
    expect(decode('-007.500')).toEqual(value('-007.500'));
  });

  it('R5 C14b malformed bounds stay malformed', () => {
    expect(decode('1e99999')).toEqual({ state: 'malformed' });
    expect(decode('1e256')).toEqual({ state: 'malformed' });
    expect(decode('1e255')).toEqual({ state: 'malformed' });
    expect(decode('1e254')).toMatchObject({ state: 'value' });
  });

  it('normalizes bare fractions and trailing points consistently with their exponent forms', () => {
    expect(decode('.5')).toEqual(value('0.5'));
    expect(decode('-.50')).toEqual(value('-0.50'));
    expect(decode('.5e0')).toEqual(value('0.5'));
    expect(decode('5.')).toEqual(value('5'));
    expect(decode('005.e0')).toEqual(value('005'));
    expect(decode('005.')).toEqual(value('005'));
    expect(decode('5.e0')).toEqual(value('5'));
    expect(decode('+.')).toEqual({ state: 'malformed' });
  });

  const unsigned = fc.record({
    whole: fc.stringMatching(/^[0-9]{1,6}$/u),
    fraction: fc.option(fc.stringMatching(/^[0-9]{0,4}$/u), { nil: undefined }),
    exponent: fc.option(fc.integer({ min: -20, max: 20 }), { nil: undefined }),
  }).map(({ whole, fraction, exponent }) =>
    `${whole}${fraction === undefined ? '' : `.${fraction}`}${exponent === undefined ? '' : `e${exponent}`}`);

  it('R5 C14b Property 8: a redundant leading plus is dropped in both numeric forms', () => {
    // Feature: archive-boundary-followup, Property 8: A redundant leading plus is dropped in both numeric forms
    fc.assert(fc.property(unsigned, (text) => {
      expect(decode(`+${text}`)).toEqual(decode(text));
    }), seed);
  });

  it('R5 C14b Property 9: a leading minus is preserved in both numeric forms', () => {
    // Feature: archive-boundary-followup, Property 9: A leading minus is preserved in both numeric forms
    fc.assert(fc.property(unsigned, (text) => {
      const plain = decode(text);
      const negative = decode(`-${text}`);
      if (plain.state === 'value') expect(negative).toEqual(value(`-${plain.value}`));
      else expect(negative).toEqual({ state: 'malformed' });
    }), seed);
  });
});

// ---------------------------------------------------------------- R3 (C12)

describe('R3 C12 capability matrix', () => {
  it('R3 C12 version 0x31 yields no profile and one UNSUPPORTED_VERSION at byte 0 length 1', () => {
    const bytes = build({ fields: defaultFields, rows: defaultRows, version: 0x31 });
    const result = read(bytes);
    expect(result.profileId).toBeNull();
    expect(result.rows).toHaveLength(0);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]).toMatchObject({ code: 'UNSUPPORTED_VERSION', locator: { byteRange: { start: 0, length: 1 } } });
  });

  it('R3 C12 version 0x03 without memo reads as Profile A', () => {
    const result = read(build({ fields: defaultFields, rows: defaultRows, version: 0x03 }));
    expect(result.profileId).toBe('A-dbase3');
    expect(codes(result).filter((c) => c.startsWith('MEMO_'))).toEqual([]);
    expect(result.rows).toHaveLength(2);
  });

  it('R3 C12 version 0x03 declaring an M field yields HEADER_INVALID', () => {
    const result = read(build({ fields: [{ name: 'NOTE', type: 'M', length: 10 }], version: 0x03 }));
    expect(result.diagnostics[0]).toMatchObject({ code: 'HEADER_INVALID', locator: { byteRange: { start: 0, length: 1 } } });
  });

  it('R3 C12 unsupported code-page mark raises CODEPAGE_UNSUPPORTED at byte 29 length 1', () => {
    const baseline = read(build({ fields: defaultFields, rows: defaultRows }));
    const bytes = build({ fields: defaultFields, rows: defaultRows });
    bytes[29] = 0xff;
    const result = read(bytes);
    expect(result.diagnostics).toContainEqual(expect.objectContaining({
      code: 'CODEPAGE_UNSUPPORTED', locator: expect.objectContaining({ byteRange: { start: 29, length: 1 } }),
    }));
    expect(result.rows.map((r) => r.fields.map((f) => hex(f.rawBytes))))
      .toEqual(baseline.rows.map((r) => r.fields.map((f) => hex(f.rawBytes))));
  });

  it('R3 C12 L field holding ? yields value unknown', () => {
    const marks = ['T', 'Y', 'F', 'N', '?', 'X'];
    const result = read(build({ fields: [{ name: 'FLAG', type: 'L', length: 1 }], rows: marks.map((m) => [m]) }));
    const states = result.rows.map((r) => [r.fields[0].state, r.fields[0].value]);
    expect(states).toEqual([
      ['value', true], ['value', true], ['value', false], ['value', false], ['value', 'unknown'], ['malformed', undefined],
    ]);
  });

  const nullableNames = Array.from({ length: 9 }, (_, i) => `N${i + 1}`);
  const nullable = (flagBytes: number): FieldSpec[] => [
    ...nullableNames.map((name) => ({ name, type: 'C', length: 1, flags: 0x02 })),
    { name: '_NullFlags', type: '0', length: flagBytes, flags: 0x01 },
  ];
  const cells = (flags: number[]): Cell[] => [...nullableNames.map(() => 'A'), flags];

  it('R3 C12 two nullable fields take null bits 0 to 7 and a further field reads bit 8 from the second _NullFlags byte when the bitmap is two bytes wide', () => {
    const result = read(build({ fields: nullable(2), rows: [cells([0x03, 0x01])], visual: true }));
    const states = result.rows[0].fields.slice(0, 9).map((f) => f.state);
    expect(states).toEqual(['null', 'null', ...Array(6).fill('undecoded'), 'null']);
    expect(codes(result)).not.toContain('NULL_STATE_UNSUPPORTED');
  });

  it('R3 C12 one-byte _NullFlags yields null-unsupported with NULL_STATE_UNSUPPORTED for a field beyond bit 7', () => {
    const result = read(build({ fields: nullable(1), rows: [cells([0x03])], visual: true }));
    const fields = result.rows[0].fields;
    expect(fields.slice(0, 2).map((f) => f.state)).toEqual(['null', 'null']);
    expect(fields[8]).toMatchObject({ state: 'null-unsupported', diagnosticCodes: ['NULL_STATE_UNSUPPORTED'] });
    expect(result.diagnostics.filter((d) => d.code === 'NULL_STATE_UNSUPPORTED')).toHaveLength(1);
  });

  it.each(['V', 'Q', 'W'])('R3 C12 V, Q or W field disables _NullFlags inference (%s)', (type) => {
    const fields: FieldSpec[] = [
      { name: 'NOTE', type: 'C', length: 1, flags: 0x02 },
      { name: 'VAR', type, length: 4 },
      { name: '_NullFlags', type: '0', length: 1, flags: 0x01 },
    ];
    const result = read(build({ fields, rows: [['A', 'abcd', [0x01]]], visual: true }));
    expect(result.rows[0].fields[0]).toMatchObject({ state: 'null-unsupported', diagnosticCodes: ['NULL_STATE_UNSUPPORTED'] });
    expect(result.diagnostics).toContainEqual(expect.objectContaining({
      code: 'UNSUPPORTED_FIELD_TYPE', locator: expect.objectContaining({ field: 'VAR' }),
    }));
  });

  describe('R3 C12 timestamp (T) field boundaries', () => {
    // Test-local proleptic Gregorian Julian day number, independent of src/.
    const jdn = (y: number, m: number, d: number) => {
      const a = Math.floor((14 - m) / 12);
      const yy = y + 4800 - a;
      const mm = m + 12 * a - 3;
      return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
    };
    const payload = (day: number, millis: number) => {
      const out = new Uint8Array(8);
      const view = new DataView(out.buffer);
      view.setInt32(0, day, true);
      view.setInt32(4, millis, true);
      return Array.from(out);
    };
    const observe = (day: number, millis: number) => {
      const result = read(build({ fields: [{ name: 'STAMP', type: 'T', length: 8 }], rows: [[payload(day, millis)]], visual: true }));
      return { state: result.rows[0].fields[0].state, value: result.rows[0].fields[0].value };
    };

    it('R3 C12 T all-zero payload is blank', () => {
      expect(observe(0, 0)).toEqual({ state: 'blank', value: undefined });
    });
    it('R3 C12 T first valid Julian day is year 1', () => {
      expect(observe(jdn(1, 1, 1), 0)).toEqual({ state: 'value', value: '0001-01-01T00:00:00' });
    });
    it('R3 C12 T last valid day of year 9999', () => {
      expect(observe(jdn(9999, 12, 31), 86_399_000)).toEqual({ state: 'value', value: '9999-12-31T23:59:59' });
    });
    it('R3 C12 T one day past year 9999 is malformed', () => {
      expect(observe(jdn(9999, 12, 31) + 1, 0).state).toBe('malformed');
    });
    it('R3 C12 T Julian day 0 with non-zero milliseconds is malformed', () => {
      expect(observe(0, 1).state).toBe('malformed');
    });
    it('R3 C12 T milliseconds equal to 86,400,000 are malformed', () => {
      expect(observe(jdn(2026, 1, 1), 86_400_000).state).toBe('malformed');
    });
  });

  it('R3 C12 VFP field displacement mismatch yields HEADER_INVALID', () => {
    const bytes = build({ fields: defaultFields, rows: defaultRows, visual: true });
    new DataView(bytes.buffer).setUint32(32 + 12, 99, true);
    const result = read(bytes);
    expect(result.diagnostics[0]).toMatchObject({ code: 'HEADER_INVALID' });
  });

  it('R3 C12 binary-flagged (0x04) C and M fields yield UNSUPPORTED_FIELD_TYPE', () => {
    const bytes = build({
      fields: [
        { name: 'BINC', type: 'C', length: 4, flags: 0x04 },
        { name: 'BINM', type: 'M', length: 4, flags: 0x04 },
      ],
      rows: [['abcd', [0, 0, 0, 0]]],
      visual: true,
    });
    const result = read(bytes);
    expect(result.diagnostics.filter((d) => d.code === 'UNSUPPORTED_FIELD_TYPE').map((d) => d.locator.field))
      .toEqual(['BINC', 'BINM']);
    expect(result.rows[0].fields.map((f) => f.state)).toEqual(['unsupported', 'unsupported']);
  });

  it('R3 C12 G and P fields yield UNSUPPORTED_FIELD_TYPE and unsupported state', () => {
    const bytes = build({
      fields: [
        { name: 'GEN', type: 'G', length: 4 },
        { name: 'PIC', type: 'P', length: 4 },
      ],
      rows: [[[0, 0, 0, 0], [0, 0, 0, 0]]],
      visual: true,
    });
    const result = read(bytes);
    expect(result.diagnostics.filter((d) => d.code === 'UNSUPPORTED_FIELD_TYPE').map((d) => d.locator.field))
      .toEqual(['GEN', 'PIC']);
    expect(result.rows[0].fields.map((f) => f.state)).toEqual(['unsupported', 'unsupported']);
  });

  it('R3 C12 F field dispatches as numeric in Profile B', () => {
    const bytes = build({
      fields: [{ name: 'FLT', type: 'F', length: 8 }],
      rows: [['   12.50'], ['        '], ['not-num ']],
      visual: true,
    });
    const result = read(bytes);
    expect(result.rows.map((r) => [r.fields[0].state, r.fields[0].value])).toEqual([
      ['value', '12.50'],
      ['blank', undefined],
      ['malformed', undefined],
    ]);
  });

  it.each([
    { name: 'FLT', type: 'F', length: 8, cell: '   12.50' },
    { name: 'INT', type: 'I', length: 4, cell: [1, 0, 0, 0] as Cell },
  ])('R3 C12 Profile A treats $type field as unsupported', ({ name, type, length, cell }) => {
    const bytes = build({
      fields: [{ name, type, length }],
      rows: [[cell]],
      visual: false,
    });
    const result = read(bytes);
    expect(result.diagnostics).toContainEqual(expect.objectContaining({
      code: 'UNSUPPORTED_FIELD_TYPE', locator: expect.objectContaining({ field: name }),
    }));
    expect(result.rows[0].fields[0].state).toBe('unsupported');
  });

  it('R3 C12 Profile A memo pointer zero is treated as blank', () => {
    const bytes = build({
      fields: [{ name: 'NOTE', type: 'M', length: 10 }],
      rows: [['         0'], ['0000000000']],
      version: 0x83,
    });
    const result = read(bytes);
    expect(result.rows.map((r) => r.fields[0].state)).toEqual(['blank', 'blank']);
  });
});
