import type { MemoSelection } from '../formats/pairing.ts';
import type { AdapterResult, MemoKind, MemoRole, TableRole } from '../formats/types.ts';

export interface IntakeIdentity {
  basisDigest: string;
  nonce: number;
}

export interface IntakeInput {
  basisDigest: string;
  table: File;
  role: TableRole;
  companions?: readonly { file: File; kind: MemoKind }[];
  selectedMemoIndex?: number;
  pace?: 'synthetic-demo';
}

export interface IntakeRequest extends IntakeInput, IntakeIdentity {
  type: 'read';
}

export interface IntakeProgress {
  source: TableRole | MemoRole;
  bytesRead: number;
  totalBytes: number;
}

export interface IntakeResult {
  adapter: AdapterResult;
  memoSelection: MemoSelection;
  schemaFingerprint: string | null;
}

export type IntakeEvent = IntakeIdentity & (
  | { type: 'progress'; progress: IntakeProgress }
  | { type: 'result'; result: IntakeResult }
  | { type: 'error'; message: string }
);

