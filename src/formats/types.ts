export type ProfileId = 'A-dbase3' | 'B-vfp';
export type TableRole = 'catalogue' | 'loans';
export type MemoRole = 'catalogue-memo' | 'loans-memo';
export type MemoKind = 'dbt' | 'fpt';

export interface ByteRange {
  start: number;
  length: number;
}

export interface Locator {
  sourceSha256: string;
  role: TableRole | MemoRole;
  byteRange: ByteRange;
  recordOrdinal?: number;
  field?: string;
}

export type DiagnosticCode =
  | 'UNSUPPORTED_VERSION' | 'HEADER_INVALID' | 'HEADER_COUNT_MISMATCH'
  | 'ROW_BEYOND_DECLARED_COUNT' | 'TRUNCATED_RECORD' | 'EOF_MARKER_ABSENT'
  | 'INVALID_DELETION_BYTE' | 'UNSUPPORTED_FIELD_TYPE' | 'VALUE_MALFORMED'
  | 'NULL_STATE_UNSUPPORTED' | 'MEMO_FILE_MISSING' | 'MEMO_POINTER_OUT_OF_RANGE'
  | 'MEMO_BLOCK_INVALID' | 'MEMO_TERMINATOR_ABSENT' | 'CODEPAGE_UNDECLARED'
  | 'CODEPAGE_UNSUPPORTED' | 'MEMO_PAYLOAD_LIMITED' | 'MEMO_BLOCK_SHARED' | 'RECORD_AFTER_EOF';

export interface Diagnostic {
  code: DiagnosticCode;
  locator: Locator;
  detail?: string;
}

export interface DbfHeader {
  version: number | null;
  lastUpdate: string | null;
  declaredRows: number;
  headerLength: number;
  recordLength: number;
  tableFlags: number;
  codePageMark: number;
}

export interface FieldDescriptor {
  name: string;
  type: string;
  offset: number;
  length: number;
  decimals: number;
  flags: number;
  supported: boolean;
  system: boolean;
  descriptorStart: number;
  nullBit?: number;
}

export type ValueState =
  | 'value' | 'blank' | 'null' | 'malformed' | 'undecoded' | 'unsupported'
  | 'null-unsupported' | 'memo-missing' | 'memo-unverified' | 'memo-limited';

export interface MemoObservation {
  block: number;
  locator: Locator;
  bytes: Uint8Array;
  terminatorBytes?: 1 | 2;
}

export interface FieldObservation {
  field: string;
  type: string;
  byteRange: ByteRange;
  rawBytes: Uint8Array;
  system: boolean;
  state: ValueState;
  value?: string | boolean;
  memo?: MemoObservation;
  diagnosticCodes?: DiagnosticCode[];
}

export interface RowObservation {
  ordinal: number;
  byteRange: ByteRange;
  deletionByte: number;
  deleted: boolean | null;
  beyondDeclaredCount: boolean;
  fields: FieldObservation[];
}

export interface Coverage {
  headerBytes: number;
  declaredRows: number;
  observedRows: number;
  beyondDeclared: number;
  missingRows: number;
  truncatedOrdinal?: number;
  unreadTailBytes: number;
  eofMarker: 'present' | 'absent';
}

export interface AdapterInput {
  bytes: Uint8Array;
  role: TableRole;
  sourceSha256: string;
  memo?: { bytes: Uint8Array; sourceSha256: string; kind: MemoKind };
  limits?: { maxRows?: number; maxMemoBytes?: number; maxByteLength?: number; maxFieldObservations?: number };
}

export interface AdapterResult {
  profileId: ProfileId | null;
  role: TableRole;
  sourceSha256: string;
  sourceBytes: Uint8Array;
  header: DbfHeader;
  fields: FieldDescriptor[];
  rows: RowObservation[];
  coverage: Coverage;
  memo?: {
    expectedKind: MemoKind;
    kind?: MemoKind;
    sourceSha256?: string;
    bytes?: Uint8Array;
    pairing: 'missing' | 'inconsistent' | 'structurally-consistent';
  };
  diagnostics: Diagnostic[];
}
