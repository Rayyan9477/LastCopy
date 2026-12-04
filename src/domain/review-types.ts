import type { Locator, TableRole } from '../formats/types.ts';
import type { ControlLine } from '../evidence/control-lines.ts';
import type { PreparedCase } from './setup.ts';

export type RowKey = `${TableRole}:${number}`;
export type Disposition = 'accepted-open' | 'historical' | 'accepted' | 'excluded' | 'held';
export type Outcome = 'accept-open' | 'accept-historical' | 'exclude' | 'hold';
export type IssueCode =
  | 'DUPLICATE_LOAN_ID' | 'ITEM_ALIAS' | 'ORPHAN_LOAN' | 'DELETED_ROW' | 'DATE_IMPLAUSIBLE'
  | 'VALUE_UNKNOWN' | 'POLICY_SENSITIVE' | 'MEMO_PAIRING_UNVERIFIED' | 'ROW_BEYOND_DECLARED_COUNT'
  | 'NOT_ON_REPORT' | 'REPORT_LINE_UNMATCHED' | 'ATTRIBUTE_MISMATCH' | 'AGGREGATE_MISMATCH'
  | 'SCOPE_INCOMPARABLE' | 'POST_CONTROL_MOVEMENT' | 'ROW_OVERRIDE';
export type IssueState = 'open' | 'held' | 'stale' | 'resolved' | 'info' | 'retired';

export interface ReviewRow {
  key: RowKey;
  role: TableRole;
  ordinal: number;
  id?: string;
  item?: string;
  label?: string;
  borrower?: string;
  branch?: string;
  issueDate?: string;
  returnDate?: string;
  returnState?: 'recorded' | 'none-recorded' | 'unknown';
  deleted: boolean | null;
  beyondDeclared: boolean;
  rawSha256: string;
  locator: Locator;
  bytes: Uint8Array;
  fields: { name: string; offset: number; length: number; type: string }[];
  memo?: { locator: Locator; bytes: Uint8Array; digest: string; text?: string };
  memoLimited?: boolean;
  catalogueBranchMissing?: boolean;
  borrowerBlank?: boolean;
  highBitUndeclared: boolean;
  missing: string[];
}
export interface ReviewBase {
  prepared: PreparedCase;
  basisDigest: string;
  rows: ReviewRow[];
  rowIndex: Map<RowKey, ReviewRow>;
  lines: ControlLine[];
  policySensitive: ReadonlySet<number>;
  datePolicies: readonly unknown[];
}
export type Citation =
  | { kind: 'row' | 'memo'; key: RowKey }
  | { kind: 'line'; id: string }
  | { kind: 'report-absence'; loanId: string }
  | { kind: 'evidence'; id: string }
  | { kind: 'policy'; id: string };

interface IndependentBase { id: string; subject: string; checkedOn: string; actor: string; note: string; independence: 'system-independent' }
export type IndependentEvidence = IndependentBase & (
  | { kind: 'shelf-check'; result: 'present' | 'absent' }
  | { kind: 'borrower-confirmation'; result: 'confirmed-out' | 'confirmed-returned'; confirmedItem?: string; confirmedIssueDate?: string }
);
export type EvidenceDraft = IndependentEvidence extends infer E
  ? E extends IndependentEvidence ? Omit<E, 'id' | 'independence'> : never : never;
export interface Policy { id: string; kind: 'exclude-unreferenced-deleted'; actor: string; rationale: string }
export interface RowDecision { key: RowKey; outcome: Outcome; item?: string; closedByEvidence?: true }
export interface Decision {
  id: string; issueKey: string; code: IssueCode; role: TableRole | 'report'; subject: string; basisDigest: string;
  dependencyDigest: string; dependencySnapshot: string; outcomes: RowDecision[]; citations: Citation[]; actor: string;
  rationale: string; nextAction?: string; supersedes?: string; recordedAt: string;
}
export interface Journal { decisions: Decision[]; evidence: IndependentEvidence[]; policies: Policy[] }
export const emptyJournal = (): Journal => ({ decisions: [], evidence: [], policies: [] });
export interface IssueSeed {
  code: IssueCode; role: TableRole | 'report'; subject: string; rows: RowKey[]; description: string;
  blocking: boolean; info?: boolean; candidate?: RowKey; lineIds?: string[]; effectiveItems?: (string | undefined)[];
}
export interface Issue extends IssueSeed {
  key: string;
  state: IssueState;
  decision?: Decision;
  currentDependencyDigest?: string; currentDependencySnapshot?: string;
}
export interface DisposedRow extends ReviewRow {
  disposition: Disposition;
  effectiveItem?: string;
  effectiveReturnState?: ReviewRow['returnState'] | 'closed-by-evidence';
  corroboration: 'row-keyed' | 'aggregate' | 'independent' | 'none';
}


