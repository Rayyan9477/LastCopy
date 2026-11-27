import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

import { adaptDbf } from '../../src/formats/adapter.ts';

const dir = new URL('../../fixtures/golden/cedar-street/profile-b/', import.meta.url);
const golden = readFileSync(new URL('LOANS.DBF', dir));
const fpt = readFileSync(new URL('LOANS.FPT', dir));

function expanded(count) {
  const header = golden.readUInt16LE(8);
  const width = golden.readUInt16LE(10);
  const data = Buffer.alloc(header + width * count);
  golden.copy(data, 0, 0, header);
  data.writeUInt32LE(count, 4);
  for (let row = 0; row < count; row += 1) {
    const start = header + (row % 24) * width;
    golden.copy(data, header + row * width, start, start + width);
  }
  return data;
}

function narrow(count) {
  const header = 32 + 3 * 32 + 1;
  const width = 1 + 3 * 8;
  const data = Buffer.alloc(header + width * count + 1);
  data.set([3, 126, 4, 18]);
  data.writeUInt32LE(count, 4);
  data.writeUInt16LE(header, 8);
  data.writeUInt16LE(width, 10);
  for (const [index, [name, type]] of [['ID', 'C'], ['DATEOUT', 'D'], ['DATEIN', 'D']].entries()) {
    const start = 32 + index * 32;
    data.write(name, start, 'ascii');
    data.write(type, start + 11, 'ascii');
    data[start + 16] = 8;
  }
  data[header - 1] = 0x0d;
  const row = Buffer.from(' L-1001  20260401        ', 'ascii');
  for (let i = 0; i < count; i += 1) row.copy(data, header + width * i);
  data[data.length - 1] = 0x1a;
  return data;
}

function measure(bytes, memo) {
  const input = { bytes, role: 'loans', sourceSha256: 'benchmark', memo };
  global.gc();
  const before = process.memoryUsage();
  const started = performance.now();
  const result = adaptDbf(input);
  const elapsedMs = Math.round(performance.now() - started);
  global.gc();
  const after = process.memoryUsage();
  console.log(JSON.stringify({
    records: result.rows.length, fields: result.fields.length,
    inputBytes: bytes.length + (memo?.bytes.length ?? 0), elapsedMs,
    retainedHeapMiB: +((after.heapUsed - before.heapUsed) / 1024 ** 2).toFixed(1),
    rssDeltaMiB: +((after.rss - before.rss) / 1024 ** 2).toFixed(1),
  }));
}

const memo = { bytes: fpt, kind: 'fpt', sourceSha256: 'benchmark-fpt' };
measure(expanded(10_000), memo);
measure(narrow(100_000));
assert.throws(
  () => adaptDbf({ bytes: expanded(100_000), role: 'loans', sourceSha256: 'benchmark', memo }),
  /field observation limit/u,
);
console.log('100,000 rows × 10 descriptors: observed field limit before materialization.');
