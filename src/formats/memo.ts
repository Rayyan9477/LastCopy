import type { MemoKind } from './types.ts';

export type MemoResult =
  | {
      status: 'read';
      byteStart: number;
      bytes: Uint8Array;
      terminatorBytes?: 1 | 2;
    }
  | {
      status: 'invalid';
      code: 'MEMO_POINTER_OUT_OF_RANGE' | 'MEMO_BLOCK_INVALID' | 'MEMO_TERMINATOR_ABSENT';
      detail: string;
      byteStart?: number;
    }
  | {
      // A structurally plausible memo that the read cap stops us from checking. Not valid, not malformed.
      status: 'limited';
      code: 'MEMO_PAYLOAD_LIMITED';
      detail: string;
    };

export interface MemoReader {
  headerFault?: Extract<MemoResult, { status: 'invalid' }>;
  read(block: number): MemoResult;
}

const MIN_HEADER_BYTES = 512;
const DBT_BLOCK_BYTES = 512;
const DBT_TERMINATOR_BYTE = 0x1a;
const FPT_BLOCK_HEADER_BYTES = 8;
const FPT_TEXT_BLOCK_TYPE = 1;

function invalidHeaderReader(detail: string): MemoReader {
  const headerFault = { status: 'invalid', code: 'MEMO_BLOCK_INVALID', detail } as const;
  return { headerFault, read: () => headerFault };
}

function outOfRange(detail: string, byteStart?: number): MemoResult {
  return byteStart === undefined
    ? { status: 'invalid', code: 'MEMO_POINTER_OUT_OF_RANGE', detail }
    : { status: 'invalid', code: 'MEMO_POINTER_OUT_OF_RANGE', detail, byteStart };
}

function blockInvalid(detail: string, byteStart: number): MemoResult {
  return {
    status: 'invalid',
    code: 'MEMO_BLOCK_INVALID',
    detail,
    byteStart,
  };
}

function openDbtMemo(
  data: Uint8Array,
  view: DataView,
  maxMemoBytes: number,
): MemoReader {
  if (data.byteLength < MIN_HEADER_BYTES) {
    return invalidHeaderReader(
      `DBT header truncated: expected at least ${MIN_HEADER_BYTES} bytes, got ${data.byteLength}`,
    );
  }

  const nextFreeBlock = view.getUint32(0, true);
  if (nextFreeBlock < 1) {
    return invalidHeaderReader(
      `DBT header invalid: next-free block must be >= 1, got ${nextFreeBlock}`,
    );
  }

  const maxSafeBlock = Math.floor(Number.MAX_SAFE_INTEGER / DBT_BLOCK_BYTES);
  if (nextFreeBlock > maxSafeBlock) {
    return invalidHeaderReader(
      `DBT header invalid: next-free block ${nextFreeBlock} overflows safe byte offset`,
    );
  }

  const nextFreeByte = nextFreeBlock * DBT_BLOCK_BYTES;
  const scanLimit = Math.min(data.byteLength, nextFreeByte);

  function read(block: number): MemoResult {
    if (!Number.isSafeInteger(block) || block <= 0) {
      return outOfRange(`DBT block pointer must be a positive safe integer, got ${block}`);
    }

    if (block > maxSafeBlock) {
      return outOfRange(`DBT block pointer ${block} overflows safe byte offset`);
    }

    const byteStart = block * DBT_BLOCK_BYTES;
    if (block >= nextFreeBlock) {
      return outOfRange(
        `DBT block pointer ${block} is at or past next-free block ${nextFreeBlock}`,
        byteStart,
      );
    }

    if (byteStart >= data.byteLength) {
      return outOfRange(
        `DBT block pointer ${block} (offset ${byteStart}) is at or past physical EOF (${data.byteLength})`,
        byteStart,
      );
    }

    // Search at most the cap plus one terminator byte, and never past the scan limit.
    const searchEnd = Math.min(scanLimit, byteStart + maxMemoBytes + 1);

    let terminatorIndex = -1;
    for (let i = byteStart; i < searchEnd; i += 1) {
      if (data[i] === DBT_TERMINATOR_BYTE) {
        terminatorIndex = i;
        break;
      }
    }

    if (terminatorIndex === -1) {
      if (searchEnd < scanLimit) {
        return {
          status: 'limited',
          code: 'MEMO_PAYLOAD_LIMITED',
          detail: `DBT memo at offset ${byteStart} has no terminator within the ${maxMemoBytes}-byte read cap and ${scanLimit - searchEnd} more bytes remain unread.`,
        };
      }
      return {
        status: 'invalid',
        code: 'MEMO_TERMINATOR_ABSENT',
        detail: `DBT terminator 0x1A not found within ${searchEnd - byteStart} bytes from offset ${byteStart}`,
        byteStart,
      };
    }

    const hasSecondTerminator =
      terminatorIndex + 1 < scanLimit && data[terminatorIndex + 1] === DBT_TERMINATOR_BYTE;

    return {
      status: 'read',
      byteStart,
      bytes: data.subarray(byteStart, terminatorIndex),
      terminatorBytes: hasSecondTerminator ? 2 : 1,
    };
  }
  return { read };
}

function openFptMemo(
  data: Uint8Array,
  view: DataView,
  maxMemoBytes: number,
): MemoReader {
  if (data.byteLength < MIN_HEADER_BYTES) {
    return invalidHeaderReader(
      `FPT header truncated: expected at least ${MIN_HEADER_BYTES} bytes, got ${data.byteLength}`,
    );
  }

  const nextFreeBlock = view.getUint32(0, false);
  const blockSize = view.getUint16(6, false);

  if (blockSize === 0) {
    return invalidHeaderReader('FPT header invalid: block size must be > 0');
  }

  const maxSafeBlock = Math.floor(Number.MAX_SAFE_INTEGER / blockSize);
  if (nextFreeBlock > maxSafeBlock) {
    return invalidHeaderReader(
      `FPT header invalid: next-free block ${nextFreeBlock} * ${blockSize} overflows safe byte offset`,
    );
  }

  const nextFreeByte = nextFreeBlock * blockSize;
  if (nextFreeByte < MIN_HEADER_BYTES) {
    return invalidHeaderReader(
      `FPT header invalid: next-free offset ${nextFreeByte} precedes minimum ${MIN_HEADER_BYTES}-byte header`,
    );
  }

  const availableEnd = Math.min(data.byteLength, nextFreeByte);

  function read(block: number): MemoResult {
    if (!Number.isSafeInteger(block) || block <= 0) {
      return outOfRange(`FPT block pointer must be a positive safe integer, got ${block}`);
    }

    if (block > maxSafeBlock) {
      return outOfRange(`FPT block pointer ${block} overflows safe byte offset`);
    }

    const byteStart = block * blockSize;
    if (byteStart < MIN_HEADER_BYTES) {
      return outOfRange(
        `FPT block pointer ${block} (offset ${byteStart}) falls inside ${MIN_HEADER_BYTES}-byte header`,
        byteStart,
      );
    }

    if (byteStart >= nextFreeByte) {
      return outOfRange(
        `FPT block pointer ${block} (offset ${byteStart}) is at or past next-free offset ${nextFreeByte}`,
        byteStart,
      );
    }

    if (byteStart >= data.byteLength) {
      return outOfRange(
        `FPT block pointer ${block} (offset ${byteStart}) is at or past physical EOF (${data.byteLength})`,
        byteStart,
      );
    }

    if (availableEnd - byteStart < FPT_BLOCK_HEADER_BYTES) {
      return blockInvalid(
        `FPT block header truncated at offset ${byteStart}: need ${FPT_BLOCK_HEADER_BYTES} bytes, have ${availableEnd - byteStart}`,
        byteStart,
      );
    }

    const blockType = view.getUint32(byteStart, false);
    const payloadLength = view.getUint32(byteStart + 4, false);

    if (blockType !== FPT_TEXT_BLOCK_TYPE) {
      return blockInvalid(
        `FPT block at offset ${byteStart} has unsupported type ${blockType}`,
        byteStart,
      );
    }

    const payloadStart = byteStart + FPT_BLOCK_HEADER_BYTES;
    const remainingBytes = availableEnd - payloadStart;
    if (payloadLength > remainingBytes) {
      return blockInvalid(
        `FPT block payload truncated at offset ${payloadStart}: declared ${payloadLength} bytes, available ${remainingBytes}`,
        byteStart,
      );
    }

    // The block is physically contained, so the cap is the only reason not to read it.
    if (payloadLength > maxMemoBytes) {
      return {
        status: 'limited',
        code: 'MEMO_PAYLOAD_LIMITED',
        detail: `FPT block payload length ${payloadLength} at offset ${byteStart} exceeds the ${maxMemoBytes}-byte read cap.`,
      };
    }

    return {
      status: 'read',
      byteStart: payloadStart,
      bytes: data.subarray(payloadStart, payloadStart + payloadLength),
    };
  }
  return { read };
}

export function openMemo(
  kind: MemoKind,
  data: Uint8Array,
  maxMemoBytes: number,
): MemoReader {
  if (!Number.isSafeInteger(maxMemoBytes) || maxMemoBytes < 0) {
    return invalidHeaderReader('The memo size cap must be a nonnegative safe integer.');
  }
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  switch (kind) {
    case 'dbt':
      return openDbtMemo(data, view, maxMemoBytes);
    case 'fpt':
      return openFptMemo(data, view, maxMemoBytes);
    default: {
      const exhaustive: never = kind;
      return invalidHeaderReader(`Unsupported memo kind: ${String(exhaustive)}`);
    }
  }
}
