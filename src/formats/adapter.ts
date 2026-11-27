import { declaredCodePage } from './codepages/index.ts';
import { inspectHeader } from './header.ts';
import { openMemo } from './memo.ts';
import type { MemoReader, MemoResult } from './memo.ts';
import { asAscii, decodeScalar } from './scalars.ts';
import type {
  AdapterInput, AdapterResult, Coverage, DiagnosticCode, FieldDescriptor, FieldObservation, MemoKind, MemoRole,
} from './types.ts';

export const maxInputBytes = 100 * 1024 * 1024;
export const maxTableRows = 100_000;
export const maxFieldObservations = 350_000;
const maxMemoPayload = 64 * 1024;

function positiveLimit(value: number | undefined, fallback: number): number {
  const limit = value ?? fallback;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > fallback) {
    throw new RangeError(`Limit must be an integer between 1 and ${fallback}.`);
  }
  return limit;
}

function scopeCoverage(
  bytes: Uint8Array, headerBytes: number, width: number, declaredRows: number, limit: number,
): Coverage {
  let offset = headerBytes;
  let observedRows = 0;
  while (
    offset < bytes.length && bytes[offset] !== 0x1a && width > 0 && bytes.length - offset >= width
  ) {
    observedRows += 1;
    if (observedRows > limit) throw new RangeError(`Table exceeds the ${limit} physical-row limit.`);
    offset += width;
  }
  const eof = width > 0 && bytes[offset] === 0x1a;
  const unreadTailBytes = bytes.length - offset - Number(eof);
  return {
    headerBytes, declaredRows, observedRows,
    beyondDeclared: Math.max(0, observedRows - declaredRows),
    missingRows: Math.max(0, declaredRows - observedRows),
    unreadTailBytes, eofMarker: eof ? 'present' : 'absent',
    ...(width > 0 && !eof && unreadTailBytes > 0 ? { truncatedOrdinal: observedRows + 1 } : {}),
  };
}

function pointerValue(bytes: Uint8Array, kind: MemoKind): number | undefined {
  if (kind === 'fpt') {
    return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true);
  }
  const text = asAscii(bytes).replace(/^ +| +$/gu, '');
  return /^\d*$/u.test(text) ? Number(text) : undefined;
}

export function adaptDbf(input: AdapterInput): AdapterResult {
  const { bytes, sourceSha256, role, memo } = input;
  const inputLimit = positiveLimit(input.limits?.maxByteLength, maxInputBytes);
  const rowLimit = positiveLimit(input.limits?.maxRows, maxTableRows);
  const fieldLimit = positiveLimit(input.limits?.maxFieldObservations, maxFieldObservations);
  const memoLimit = positiveLimit(input.limits?.maxMemoBytes, maxMemoPayload);
  if (bytes.length > inputLimit || (memo && memo.bytes.length > inputLimit)) {
    throw new RangeError(`A source exceeds the ${inputLimit}-byte input limit.`);
  }

  const { profileId, header, headerBytes, fields, fault } = inspectHeader(bytes);
  const readable = !fault && profileId !== null;
  const coverage = scopeCoverage(bytes, headerBytes, readable ? header.recordLength : 0, header.declaredRows, rowLimit);
  if (coverage.observedRows * fields.length > fieldLimit) {
    throw new RangeError(`Table exceeds the ${fieldLimit}-field observation limit.`);
  }
  const result: AdapterResult = {
    profileId, role, sourceSha256, sourceBytes: bytes, header, fields, rows: [], coverage, diagnostics: [],
  };

  function diagnose(code: DiagnosticCode, start: number, length: number, detail?: string, recordOrdinal?: number, field?: string) {
    result.diagnostics.push({
      code, locator: { role, sourceSha256, byteRange: { start, length }, recordOrdinal, field }, detail,
    });
  }

  if (fault) {
    diagnose('HEADER_INVALID', fault.start, fault.length, fault.detail);
    return result;
  }
  if (!profileId) {
    diagnose('UNSUPPORTED_VERSION', 0, 1, `DBF version 0x${header.version?.toString(16)} is outside the supported profiles.`);
    return result;
  }

  if (coverage.declaredRows !== coverage.observedRows) {
    diagnose('HEADER_COUNT_MISMATCH', 4, 4, `Declared ${coverage.declaredRows}, observed ${coverage.observedRows}.`);
  }
  if (coverage.truncatedOrdinal !== undefined) {
    diagnose('TRUNCATED_RECORD', bytes.length - coverage.unreadTailBytes, coverage.unreadTailBytes, undefined, coverage.truncatedOrdinal);
  }
  if (coverage.eofMarker === 'absent') diagnose('EOF_MARKER_ABSENT', bytes.length, 0);
  for (const field of fields) {
    if (!field.supported) {
      diagnose('UNSUPPORTED_FIELD_TYPE', field.descriptorStart + 11, 1, `Unsupported ${field.type} field layout.`, undefined, field.name);
    }
  }

  const codePage = declaredCodePage(header.codePageMark);
  if (header.codePageMark !== 0 && !codePage) {
    diagnose('CODEPAGE_UNSUPPORTED', 29, 1, `No decoder is configured for mark 0x${header.codePageMark.toString(16)}.`);
  }

  const kind: MemoKind = profileId === 'A-dbase3' ? 'dbt' : 'fpt';
  const memoRole: MemoRole = role === 'catalogue' ? 'catalogue-memo' : 'loans-memo';
  const memoFlagOffset = kind === 'dbt' ? 0 : 28;
  const usesMemo = fields.some((field) => field.type === 'M' && field.supported);
  const reader: MemoReader | undefined = usesMemo && memo?.kind === kind ? openMemo(kind, memo.bytes, memoLimit) : undefined;
  if (usesMemo) {
    const pairing = !memo ? 'missing' : !reader || reader.headerFault ? 'inconsistent' : 'structurally-consistent';
    result.memo = { expectedKind: kind, kind: memo?.kind, sourceSha256: memo?.sourceSha256, bytes: memo?.bytes, pairing };
    if (!memo) diagnose('MEMO_FILE_MISSING', memoFlagOffset, 1);
    else if (!reader) diagnose('MEMO_BLOCK_INVALID', memoFlagOffset, 1, `Expected a .${kind} companion; received .${memo.kind}.`);
    else if (reader.headerFault) {
      result.diagnostics.push({
        code: reader.headerFault.code, detail: reader.headerFault.detail,
        locator: { role: memoRole, sourceSha256: memo.sourceSha256, byteRange: { start: 0, length: Math.min(memo.bytes.length, 512) } },
      });
    }
  }

  const nullFlags = fields.some((field) => /[VQW]/u.test(field.type)) ? undefined
    : fields.find((field) => field.system && field.type === '0' && field.name.toUpperCase() === '_NULLFLAGS');
  let undeclaredHighBit = false;
  const memoCache = new Map<number, MemoResult>();

  function readField(field: FieldDescriptor, rowStart: number, ordinal: number): FieldObservation {
    const start = rowStart + field.offset;
    const rawBytes = bytes.subarray(start, start + field.length);
    const location = { field: field.name, type: field.type, byteRange: { start, length: field.length }, rawBytes, system: field.system };
    function invalid(code: DiagnosticCode, detail?: string) {
      diagnose(code, start, field.length, detail, ordinal, field.name);
      return { ...location, state: 'malformed' as const, diagnosticCodes: [code] };
    }
    if (!field.supported || field.system) return { ...location, state: 'unsupported' };
    if (field.nullBit !== undefined) {
      const index = Math.floor(field.nullBit / 8);
      if (!nullFlags || index >= nullFlags.length) {
        diagnose('NULL_STATE_UNSUPPORTED', start, field.length, undefined, ordinal, field.name);
        return { ...location, state: 'null-unsupported', diagnosticCodes: ['NULL_STATE_UNSUPPORTED'] };
      }
      if (bytes[rowStart + nullFlags.offset + index] & (1 << (field.nullBit % 8))) {
        return { ...location, state: 'null' };
      }
    }
    if (field.type === 'M') {
      const block = pointerValue(rawBytes, kind);
      if (block === undefined) {
        if (result.memo && result.memo.pairing !== 'missing') result.memo.pairing = 'inconsistent';
        return invalid('VALUE_MALFORMED', 'The memo pointer is not decimal ASCII.');
      }
      if (block === 0) return { ...location, state: 'blank' };
      if (!memo) return { ...location, state: 'memo-missing', diagnosticCodes: ['MEMO_FILE_MISSING'] };
      if (!reader || reader.headerFault) {
        return { ...location, state: 'malformed', diagnosticCodes: ['MEMO_BLOCK_INVALID'] };
      }
      let content = memoCache.get(block);
      if (!content) {
        content = reader.read(block);
        memoCache.set(block, content);
      }
      if (content.status === 'invalid') {
        result.memo!.pairing = 'inconsistent';
        return invalid(content.code, content.detail);
      }
      if (header.codePageMark === 0 && content.bytes.some((byte) => byte >= 0x80)) undeclaredHighBit = true;
      return {
        ...location, state: 'memo-unverified',
        memo: {
          block, bytes: content.bytes, terminatorBytes: content.terminatorBytes,
          locator: {
            role: memoRole, sourceSha256: memo.sourceSha256, recordOrdinal: ordinal, field: field.name,
            byteRange: { start: content.byteStart, length: content.bytes.length },
          },
        },
      };
    }
    if (field.type === 'C' && header.codePageMark === 0 && rawBytes.some((byte) => byte >= 0x80)) undeclaredHighBit = true;
    const scalar = decodeScalar(field, rawBytes);
    return scalar.state === 'malformed' ? invalid('VALUE_MALFORMED') : { ...location, ...scalar };
  }

  for (let ordinal = 1; ordinal <= coverage.observedRows; ordinal += 1) {
    const start = headerBytes + (ordinal - 1) * header.recordLength;
    const deletionByte = bytes[start];
    const deleted = deletionByte === 0x2a ? true : deletionByte === 0x20 ? false : null;
    const beyondDeclaredCount = ordinal > header.declaredRows;
    if (deleted === null) diagnose('INVALID_DELETION_BYTE', start, 1, undefined, ordinal);
    if (beyondDeclaredCount) diagnose('ROW_BEYOND_DECLARED_COUNT', start, header.recordLength, undefined, ordinal);
    result.rows.push({
      ordinal, byteRange: { start, length: header.recordLength }, deletionByte, deleted, beyondDeclaredCount,
      fields: fields.map((field) => readField(field, start, ordinal)),
    });
  }
  if (undeclaredHighBit) diagnose('CODEPAGE_UNDECLARED', 29, 1);
  return result;
}
