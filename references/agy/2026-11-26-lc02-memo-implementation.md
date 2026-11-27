# LC-02 AGY memo-reader contribution

Sanitized implementation request. Conversation `1f89adcb-903b-4e38-9fba-dbe5c35562a2` returned SUCCESS after 68.8167841 seconds. AGY generated the first DBT/FPT reader design and code in stdout. Codex integrated it, corrected the FPT success locator to the payload start, exposed header validation separately, and required a finite configured cap.

## Brief

```text
Implement a self-contained TypeScript module for a local, evidence-preserving DBF parser. Work only from this synthetic interface, no tools/files/shell/network. Return TypeScript code only, without markdown fences if possible. Use types and readable control flow. The module owns bounded DBT/FPT decoding only; caller parses pointers, identifies companion and derives pairing state.
Public API: export type MemoKind = 'dbt' | 'fpt'; export type MemoResult = {status:'read'; byteStart:number; bytes:Uint8Array; terminatorBytes?:1|2} | {status:'invalid'; code:'MEMO_POINTER_OUT_OF_RANGE'|'MEMO_BLOCK_INVALID'|'MEMO_TERMINATOR_ABSENT'; detail:string; byteStart?:number}; export function openMemo(kind:MemoKind,data:Uint8Array, maxMemoBytes:number):(block:number)=>MemoResult.
DBT (bounded dBASE III PLUS): 512 byte header and blocks, uint32 LE next-free block at 0; text is at block*512 and ends at the first 0x1A, including a second 0x1A in terminator evidence only if available. Never scan past min(physical EOF, declared next-free block, and configured cap; allow a terminator exactly after maxMemoBytes payload). DBT next-free is an exclusive block bound; data may physically end before the next block boundary. Non-positive or out-of-range pointer is MEMO_POINTER_OUT_OF_RANGE; missing terminator is MEMO_TERMINATOR_ABSENT.
FPT (bounded VFP): 512-byte minimum header; next-free uint32 BE at 0 and block size uint16 BE at 6. Text blocks have uint32 BE type 1 and uint32 BE byte length followed by payload. Pointer offset must be >=512 and before next-free and physical EOF. Reject unsupported type and invalid/truncated/over-cap payload as MEMO_BLOCK_INVALID. Limit bounds using safe exact number arithmetic; do not require padding to complete the final block. Empty header at 512 may have next-free at first data block. Use byteOffset-aware DataView. Return view rather than allocation or text decoding. Header faults are MEMO_BLOCK_INVALID returned consistently when dereferenced. Pairing caller still decides whether text is verified. Prioritize exhaustive bounds and clean typecheck.
```

## Original AGY output

```ts
export type MemoKind = 'dbt' | 'fpt';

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
    };

const MIN_HEADER_BYTES = 512;
const DBT_BLOCK_BYTES = 512;
const DBT_TERMINATOR_BYTE = 0x1a;
const FPT_BLOCK_HEADER_BYTES = 8;
const FPT_TEXT_BLOCK_TYPE = 1;

function invalidHeaderReader(detail: string): (block: number) => MemoResult {
  return () => ({
    status: 'invalid',
    code: 'MEMO_BLOCK_INVALID',
    detail,
  });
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
): (block: number) => MemoResult {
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

  return (block: number): MemoResult => {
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

    const availableBytes = scanLimit - byteStart;
    const allowedPayloadBytes = Math.min(availableBytes, maxMemoBytes);
    const searchEnd =
      allowedPayloadBytes < availableBytes
        ? byteStart + allowedPayloadBytes + 1
        : scanLimit;

    let terminatorIndex = -1;
    for (let i = byteStart; i < searchEnd; i += 1) {
      if (data[i] === DBT_TERMINATOR_BYTE) {
        terminatorIndex = i;
        break;
      }
    }

    if (terminatorIndex === -1) {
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
  };
}

function openFptMemo(
  data: Uint8Array,
  view: DataView,
  maxMemoBytes: number,
): (block: number) => MemoResult {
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

  return (block: number): MemoResult => {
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

    if (payloadLength > maxMemoBytes) {
      return blockInvalid(
        `FPT block payload length ${payloadLength} at offset ${byteStart} exceeds cap ${maxMemoBytes}`,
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

    return {
      status: 'read',
      byteStart,
      bytes: data.subarray(payloadStart, payloadStart + payloadLength),
    };
  };
}

export function openMemo(
  kind: MemoKind,
  data: Uint8Array,
  maxMemoBytes: number,
): (block: number) => MemoResult {
  if (
    typeof maxMemoBytes !== 'number' ||
    Number.isNaN(maxMemoBytes) ||
    maxMemoBytes < 0 ||
    (Number.isFinite(maxMemoBytes) && !Number.isSafeInteger(maxMemoBytes))
  ) {
    return invalidHeaderReader(`Invalid maxMemoBytes configuration: ${String(maxMemoBytes)}`);
  }

  const effectiveMaxMemoBytes = Number.isFinite(maxMemoBytes)
    ? maxMemoBytes
    : Number.MAX_SAFE_INTEGER;

  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

  switch (kind) {
    case 'dbt':
      return openDbtMemo(data, view, effectiveMaxMemoBytes);
    case 'fpt':
      return openFptMemo(data, view, effectiveMaxMemoBytes);
    default: {
      const exhaustive: never = kind;
      return invalidHeaderReader(`Unsupported memo kind: ${String(exhaustive)}`);
    }
  }
}
```
