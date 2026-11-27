import { adaptDbf, maxInputBytes } from '../formats/adapter.ts';
import { inspectHeader } from '../formats/header.ts';
import { selectMemo } from '../formats/pairing.ts';
import type { FieldDescriptor, MemoKind } from '../formats/types.ts';
import type { IntakeEvent, IntakeProgress, IntakeRequest, IntakeResult } from './protocol.ts';

const defaultChunkSize = 1024 * 1024;
const maxCaseBytes = 250 * 1024 * 1024;
type Progress = (event: IntakeEvent) => void;

function checkSize(file: File, limit: number) {
  if (!Number.isSafeInteger(file.size) || file.size < 0 || file.size > limit) {
    throw new RangeError(`The selected input exceeds the ${limit}-byte file limit.`);
  }
}

async function readFile(
  file: File, role: IntakeProgress['source'], chunkSize: number, publish: (progress: IntakeProgress) => void, paced: boolean,
): Promise<Uint8Array<ArrayBuffer>> {
  const bytes = new Uint8Array(file.size);
  for (let start = 0; start < file.size; start += chunkSize) {
    const end = Math.min(start + chunkSize, file.size);
    const part = new Uint8Array(await file.slice(start, end).arrayBuffer());
    if (part.length !== end - start) throw new Error('The selected source returned an incomplete read.');
    bytes.set(part, start);
    publish({ source: role, bytesRead: end, totalBytes: file.size });
    if (paced) await new Promise((resolve) => setTimeout(resolve, 220));
  }
  return bytes;
}

async function fingerprint(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function schemaBytes(version: number | null, fields: FieldDescriptor[]): Uint8Array<ArrayBuffer> {
  const descriptors = fields.map(({ name, type, length, decimals, flags }) => ({ decimals, flags, length, name, type }));
  return new TextEncoder().encode(JSON.stringify({ fields: descriptors, version }));
}

function expectedMemo(table: Uint8Array): MemoKind | undefined {
  const inspected = inspectHeader(table);
  if (inspected.fault || !inspected.fields.some((field) => field.type === 'M' && field.supported)) return;
  return inspected.profileId === 'B-vfp' ? 'fpt' : 'dbt';
}

export async function readIntake(
  request: IntakeRequest,
  notify: Progress,
  constraints: { chunkSize?: number; inputBytes?: number; caseBytes?: number } = {},
): Promise<{ result: IntakeResult; transfer: ArrayBuffer[] }> {
  const { table, role, companions = [], selectedMemoIndex, basisDigest, nonce } = request;
  const inputBytes = constraints.inputBytes ?? maxInputBytes;
  const caseBytes = constraints.caseBytes ?? maxCaseBytes;
  const paced = request.pace === 'synthetic-demo';
  const chunkSize = constraints.chunkSize ?? (paced ? 256 : defaultChunkSize);
  if (
    !Number.isSafeInteger(inputBytes) || inputBytes < 1 || inputBytes > maxInputBytes
    || !Number.isSafeInteger(caseBytes) || caseBytes < 1 || caseBytes > maxCaseBytes
    || !Number.isSafeInteger(chunkSize) || chunkSize < 1 || chunkSize > defaultChunkSize
  ) throw new RangeError('Invalid intake byte limits.');

  checkSize(table, inputBytes);
  for (const companion of companions) checkSize(companion.file, inputBytes);
  if (selectedMemoIndex !== undefined) {
    if (!Number.isInteger(selectedMemoIndex) || selectedMemoIndex < 0 || selectedMemoIndex >= companions.length) {
      throw new RangeError('The selected memo companion is no longer available.');
    }
  }
  const total = companions.reduce((bytes, item) => bytes + item.file.size, table.size);
  if (!Number.isSafeInteger(total) || total > caseBytes) throw new RangeError('The selected files exceed the case byte limit.');

  const publish = (progress: IntakeProgress) => notify({ type: 'progress', basisDigest, nonce, progress });
  const tableBytes = await readFile(table, role, chunkSize, publish, paced);
  const memoSelection = selectMemo(expectedMemo(tableBytes), companions, selectedMemoIndex);
  const chosen = memoSelection.state === 'selected' ? companions[memoSelection.index] : undefined;
  const transfer = [tableBytes.buffer];
  let memo: { kind: MemoKind; bytes: Uint8Array<ArrayBuffer>; sourceSha256: string } | undefined;
  if (chosen) {
    const memoRole = role === 'loans' ? 'loans-memo' : 'catalogue-memo';
    const bytes = await readFile(chosen.file, memoRole, chunkSize, publish, paced);
    memo = { bytes, kind: chosen.kind, sourceSha256: await fingerprint(bytes) };
    transfer.push(bytes.buffer);
  }
  const adapter = adaptDbf({
    bytes: tableBytes, role, memo, sourceSha256: await fingerprint(tableBytes),
    limits: { maxByteLength: inputBytes },
  });
  const schemaFingerprint = adapter.fields.length
    ? await fingerprint(schemaBytes(adapter.header.version, adapter.fields))
    : null;
  return { result: { adapter, memoSelection, schemaFingerprint }, transfer };
}

