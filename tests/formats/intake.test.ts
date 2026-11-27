import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';

import { adaptDbf } from '../../src/formats/adapter.ts';
import { IntakeHost } from '../../src/worker/host.ts';
import { readIntake } from '../../src/worker/intake.ts';
import type { IntakeEvent, IntakeRequest, IntakeResult } from '../../src/worker/protocol.ts';

const fixtures = new URL('../../fixtures/golden/cedar-street/profile-a/', import.meta.url);
const source = readFileSync(new URL('LOANS.DBF', fixtures));
const notes = readFileSync(new URL('LOANS.DBT', fixtures));
const input = () => ({
  type: 'read' as const, basisDigest: 'current', nonce: 1, role: 'loans' as const,
  table: new File([new Uint8Array(source)], 'renamed.archive'),
  companions: [{ file: new File([new Uint8Array(notes)], 'renamed.notes'), kind: 'dbt' as const }],
});
const hash = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

function fakeWorker() {
  const worker: Pick<Worker, 'postMessage' | 'terminate' | 'onmessage' | 'onerror' | 'onmessageerror'> = {
    postMessage: vi.fn(),
    terminate: vi.fn(),
    onmessage: null,
    onerror: null,
    onmessageerror: null,
  };
  return worker;
}
const event = (data: IntakeEvent): MessageEvent<IntakeEvent> => new MessageEvent('message', { data });

it('reads only bounded slices and transfers both original backing buffers with matching hashes', async () => {
  const request = input();
  const slices = vi.spyOn(request.table, 'slice');
  const messages: IntakeEvent[] = [];
  const { result, transfer } = await readIntake(request, (item) => messages.push(item), { chunkSize: 128 });
  expect(slices.mock.calls.every(([start, end]) => end! - start! <= 128)).toBe(true);
  expect(messages.every((item) => item.basisDigest === request.basisDigest && item.nonce === request.nonce)).toBe(true);
  expect(result.adapter.sourceSha256).toBe(hash(source));
  expect(result.adapter.memo?.sourceSha256).toBe(hash(notes));
  expect(result.adapter.rows).toHaveLength(24);
  const copied = structuredClone(result, { transfer });
  expect(transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
  expect(new Uint8Array(copied.adapter.rows[0].fields[0].rawBytes.buffer)).toEqual(new Uint8Array(source));
  const memo = copied.adapter.rows[6].fields.find((field) => field.memo)?.memo;
  expect(new Uint8Array(memo!.bytes.buffer)).toEqual(new Uint8Array(notes));
  expect(copied.schemaFingerprint).toMatch(/^[a-f0-9]{64}$/u);
});

it('enforces file and case limits without reading oversized files', async () => {
  const request = input();
  const tableSlice = vi.spyOn(request.table, 'slice');
  const memoSlice = vi.spyOn(request.companions[0].file, 'slice');
  await expect(readIntake(request, vi.fn(), { inputBytes: 100 })).rejects.toThrow(/file limit/u);
  expect(tableSlice).not.toHaveBeenCalled();
  await expect(readIntake(request, vi.fn(), { caseBytes: request.table.size })).rejects.toThrow(/case byte limit/u);
  expect(tableSlice).not.toHaveBeenCalled();
  expect(memoSlice).not.toHaveBeenCalled();
});

it('recognizes ambiguous candidates and isolates wrong explicit selections from scalar rows', async () => {
  const request = input();
  const duplicate = {
    ...request,
    companions: [...request.companions, { file: request.companions[0].file, kind: 'dbt' as const }],
  };
  const chosen = await readIntake(duplicate, vi.fn());
  expect(chosen.result.memoSelection).toMatchObject({ state: 'ambiguous', candidates: [0, 1] });
  expect(chosen.result.adapter.memo?.pairing).toBe('missing');
  expect(chosen.transfer).toHaveLength(1);
  const wrong: IntakeRequest = {
    ...request,
    companions: [{ file: new File([new Uint8Array(notes)], 'wrong.FPT'), kind: 'fpt' }],
    selectedMemoIndex: 0,
  };
  const bad = await readIntake(wrong, vi.fn());
  expect(bad.result.memoSelection).toMatchObject({ state: 'selected', index: 0, explicit: true });
  expect(bad.result.adapter.memo).toMatchObject({ expectedKind: 'dbt', kind: 'fpt', pairing: 'inconsistent' });
  expect(bad.result.adapter.rows).toHaveLength(24);
  expect(bad.result.adapter.diagnostics.some((item) => item.code === 'MEMO_BLOCK_INVALID')).toBe(true);
});

it('rejects a short slice instead of filling unread bytes', async () => {
  const request = input();
  vi.spyOn(request.table, 'slice').mockReturnValue(new Blob());
  await expect(readIntake(request, vi.fn())).rejects.toThrow(/incomplete read/u);
});

it('rejects cancellation and ignores late events from the old run even when the basis is unchanged', async () => {
  const old = fakeWorker();
  const next = fakeWorker();
  const factory = vi.fn().mockReturnValueOnce(old).mockReturnValueOnce(next);
  const host = new IntakeHost(factory);
  const progress = vi.fn();
  const first = host.read(input(), progress);
  const firstRejected = expect(first).rejects.toMatchObject({ name: 'AbortError' });
  const oldHandler = old.onmessage!.bind(old as Worker) as (message: MessageEvent<IntakeEvent>) => void;
  const second = host.read(input(), progress);
  await firstRejected;
  expect(old.terminate).toHaveBeenCalledOnce();
  const payload = (await readIntake(input(), vi.fn())).result;
  const current = next.onmessage!.bind(next as Worker) as (message: MessageEvent<IntakeEvent>) => void;
  const result = (basisDigest: string, nonce: number, data: IntakeResult): IntakeEvent => ({
    basisDigest, nonce, result: data, type: 'result',
  });
  oldHandler(event(result('current', 1, payload)));
  current(event(result('other', 2, payload)));
  current(event(result('current', 1, payload)));
  expect(next.terminate).not.toHaveBeenCalled();
  current(event(result('current', 2, payload)));
  await expect(second).resolves.toBe(payload);
  expect(next.terminate).toHaveBeenCalledOnce();
  expect(progress).not.toHaveBeenCalled();
});

it('cancels an active worker and recovers after posting fails', async () => {
  const active = fakeWorker();
  const fault = fakeWorker();
  vi.mocked(fault.postMessage).mockImplementation(() => { throw new Error('clone failed'); });
  const host = new IntakeHost(vi.fn().mockReturnValueOnce(active).mockReturnValueOnce(fault));
  const run = host.read(input());
  const cancelled = expect(run).rejects.toMatchObject({ name: 'AbortError' });
  host.cancel();
  host.cancel();
  await cancelled;
  expect(active.terminate).toHaveBeenCalledOnce();
  await expect(host.read(input())).rejects.toThrow('clone failed');
  expect(fault.terminate).toHaveBeenCalledOnce();
});

it('rejects excess actual rows independently of declared row count', () => {
  const understated = Uint8Array.from(source);
  new DataView(understated.buffer).setUint32(4, 1, true);
  expect(() => adaptDbf({
    bytes: understated, role: 'loans', sourceSha256: 'source', limits: { maxRows: 4 },
  })).toThrow(/physical-row limit/u);
});
