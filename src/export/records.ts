import type { DisposedRow, Issue, Journal, RowKey } from '../domain/review-types.ts';
import type { ReviewRun } from '../domain/reconcile.ts';
import { digest, reviewRulesVersion } from '../domain/digests.ts';
import type { Locator } from '../formats/types.ts';
import { validLocator } from '../persistence/case-basis.ts';
import { issueCodes, validRowKey } from '../persistence/journal.ts';
import { hasText, isEnum, isHash, isObject } from '../persistence/validation.ts';
import { validDate } from '../evidence/control-lines.ts';

const disposition = ['accepted-open', 'historical', 'accepted', 'excluded', 'held'] as const;
const corroboration = ['row-keyed', 'aggregate', 'independent', 'none'] as const;
const returnStates = ['recorded', 'none-recorded', 'unknown', 'closed-by-evidence'] as const;
const issueStates = ['open', 'held', 'stale', 'resolved', 'info', 'retired'] as const;

interface Common {
  key: RowKey;
  itemCode: string | null;
  branch: string | null;
  disposition: DisposedRow['disposition'];
  corroboration: DisposedRow['corroboration'];
  sourceDeleted: boolean | null;
  beyondDeclared: boolean;
  sourceRowSha256: string;
  locators: Locator[];
  decisionRefs: string[];
  ruleVersion: string;
}
export interface CatalogueRecord extends Common { kind: 'catalogue'; displayLabel: string | null }
export interface LoanRecord extends Common {
  kind: 'loan'; loanId: string | null; borrowerRef: string | null; issueDate: string | null;
  returnState: NonNullable<DisposedRow['effectiveReturnState']>; returnDate: string | null; controlMember: boolean;
}
export type ExceptionRecord =
  | { kind: 'row'; key: RowKey; disposition: 'excluded' | 'held' | 'override'; codes: Issue['code'][];
    reason: string; nextAction: string | null; affectedConclusion: string; locators: Locator[]; decisionRefs: string[] }
  | { kind: 'issue'; issueKey: string; code: Issue['code']; subject: string; role: Issue['role'];
    state: Issue['state']; rows: RowKey[]; reason: string; nextAction: string | null; decisionRef: string | null };
export interface BusinessRecords { catalogue: CatalogueRecord[]; loans: LoanRecord[]; exceptions: ExceptionRecord[] }

export function projectRecords(run: ReviewRun, journal: Journal): BusinessRecords {
  const issuesByRow = new Map<RowKey, Issue[]>();
  for (const issue of run.issues) if (issue.state !== 'retired') {
    for (const row of issue.rows) {
      const items = issuesByRow.get(row) ?? [];
      items.push(issue);
      issuesByRow.set(row, items);
    }
  }
  const eventsByRow = new Map<RowKey, string[]>();
  for (const event of journal.decisions) {
    for (const outcome of event.outcomes) {
      const refs = eventsByRow.get(outcome.key) ?? [];
      refs.push(event.id);
      eventsByRow.set(outcome.key, refs);
    }
  }
  const control = new Set(run.control.cohort);
  const records: BusinessRecords = { catalogue: [], loans: [], exceptions: [] };
  for (const row of run.rows) {
    const issues = issuesByRow.get(row.key) ?? [];
    const refs = new Set(eventsByRow.get(row.key));
    for (const issue of issues) if (issue.decision) refs.add(issue.decision.id);
    const decisionRefs = [...refs].sort();
    const locators = [row.locator, ...(row.memo ? [row.memo.locator] : [])];
    const common: Common = { key: row.key, itemCode: row.effectiveItem ?? null, branch: row.branch ?? null,
      disposition: row.disposition, corroboration: row.corroboration, sourceDeleted: row.deleted,
      beyondDeclared: row.beyondDeclared, sourceRowSha256: row.rawSha256, locators, decisionRefs, ruleVersion: reviewRulesVersion };
    if (row.role === 'catalogue') records.catalogue.push({ ...common, kind: 'catalogue', displayLabel: row.label ?? null });
    else records.loans.push({ ...common, kind: 'loan', loanId: row.id ?? null, borrowerRef: row.borrower ?? null,
      issueDate: row.issueDate ?? null, returnState: row.effectiveReturnState ?? 'unknown', returnDate: row.returnDate ?? null,
      controlMember: control.has(row.key) });
    const exception = row.disposition;
    if (exception !== 'excluded' && exception !== 'held') continue;
    const outcome = exception === 'excluded' ? 'exclude' : 'hold';
    const chosen = issues.find(({ state, decision }) => (state === 'held' || state === 'resolved')
      && decision?.outcomes.some((entry) => entry.key === row.key && entry.outcome === outcome));
    const pending = issues.filter(({ state }) => state === 'open' || state === 'stale' || state === 'held');
    records.exceptions.push({ kind: 'row', key: row.key, disposition: exception, codes: [...new Set(issues.map(({ code }) => code))],
      reason: chosen?.decision?.rationale ?? (pending.length ? pending.map(({ description }) => description).join(' ') : 'Outside the case scope.'),
      nextAction: chosen?.decision?.nextAction ?? null, affectedConclusion: row.role === 'loans' ? 'Loan register' : 'Catalogue',
      locators, decisionRefs });
  }
  for (const issue of run.issues) {
    records.exceptions.push({ kind: 'issue', issueKey: issue.key, code: issue.code, role: issue.role, subject: issue.subject,
      state: issue.state, rows: issue.rows, reason: issue.decision?.rationale ?? issue.description,
      nextAction: issue.decision?.nextAction ?? null, decisionRef: issue.decision?.id ?? null });
  }
  return records;
}

export const businessFingerprint = (records: BusinessRecords) => digest(records);
const nullableText = (value: unknown) => value === null || typeof value === 'string';
const nullableDate = (value: unknown) => value === null || (typeof value === 'string' && validDate(value));
const locators = (value: unknown) => Array.isArray(value) && value.length >= 1 && value.length <= 2 && value.every(validLocator);
const decisionRefs = (value: unknown) => Array.isArray(value) && value.every(isHash) && new Set(value).size === value.length;
function recordCommon(value: Record<string, unknown>) {
  return validRowKey(value.key) && nullableText(value.itemCode) && nullableText(value.branch)
    && isEnum(value.disposition, disposition) && isEnum(value.corroboration, corroboration)
    && (value.sourceDeleted === null || typeof value.sourceDeleted === 'boolean') && typeof value.beyondDeclared === 'boolean'
    && isHash(value.sourceRowSha256) && locators(value.locators) && decisionRefs(value.decisionRefs)
    && value.ruleVersion === reviewRulesVersion;
}
export function isCatalogue(value: unknown): value is CatalogueRecord {
  return isObject(value) && value.kind === 'catalogue' && recordCommon(value)
    && typeof value.key === 'string' && value.key.startsWith('catalogue:') && nullableText(value.displayLabel)
    && isEnum(value.disposition, ['accepted', 'held', 'excluded']);
}
export function isLoan(value: unknown): value is LoanRecord {
  return isObject(value) && value.kind === 'loan' && recordCommon(value)
    && typeof value.key === 'string' && value.key.startsWith('loans:') && nullableText(value.loanId) && nullableText(value.borrowerRef)
    && nullableDate(value.issueDate) && nullableDate(value.returnDate) && isEnum(value.returnState, returnStates)
    && isEnum(value.disposition, ['accepted-open', 'historical', 'held', 'excluded']) && typeof value.controlMember === 'boolean';
}
export function isException(value: unknown): value is ExceptionRecord {
  if (!isObject(value) || !hasText(value.reason) || !nullableText(value.nextAction)) return false;
  if (value.kind === 'issue') return hasText(value.issueKey) && isEnum(value.code, issueCodes) && hasText(value.subject)
    && isEnum(value.role, ['loans', 'catalogue', 'report']) && isEnum(value.state, issueStates) && Array.isArray(value.rows)
    && value.rows.every(validRowKey) && (value.decisionRef === null || isHash(value.decisionRef));
  return value.kind === 'row' && validRowKey(value.key) && isEnum(value.disposition, ['held', 'excluded', 'override'])
    && Array.isArray(value.codes) && value.codes.every((code) => isEnum(code, issueCodes))
    && hasText(value.affectedConclusion) && locators(value.locators) && decisionRefs(value.decisionRefs);
}
