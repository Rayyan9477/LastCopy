import { decisionHead } from '../domain/decision-dependencies.ts';
import { digest, sha256 } from '../domain/digests.ts';
import type { Journal } from '../domain/review-types.ts';
import type { ReleaseBasis } from './case-basis.ts';
import { hasFields, hasText, isEnum, isHash, isObject, requireValue, rowKey, textBytes } from './validation.ts';
import { validDate } from '../evidence/control-lines.ts';

export const outcomes = ['accept-open', 'accept-historical', 'exclude', 'hold'] as const;
export const issueCodes = ['DUPLICATE_LOAN_ID', 'ITEM_ALIAS', 'ORPHAN_LOAN', 'DELETED_ROW', 'DATE_IMPLAUSIBLE',
  'VALUE_UNKNOWN', 'POLICY_SENSITIVE', 'MEMO_PAIRING_UNVERIFIED', 'ROW_BEYOND_DECLARED_COUNT', 'NOT_ON_REPORT',
  'REPORT_LINE_UNMATCHED', 'ATTRIBUTE_MISMATCH', 'AGGREGATE_MISMATCH', 'SCOPE_INCOMPARABLE', 'POST_CONTROL_MOVEMENT', 'ROW_OVERRIDE'] as const;

export const validRowKey = (value: unknown) => typeof value === 'string' && rowKey.test(value);
function validCitation(value: unknown) {
  if (!isObject(value)) return false;
  switch (value.kind) {
    case 'row': case 'memo': return validRowKey(value.key);
    case 'line': return hasText(value.id);
    case 'evidence': case 'policy': return isHash(value.id);
    case 'report-absence': return hasText(value.loanId);
    default: return false;
  }
}

export async function readJournal(value: unknown): Promise<Journal> {
  requireValue(isObject(value) && Array.isArray(value.decisions) && Array.isArray(value.evidence) && Array.isArray(value.policies),
    'Invalid review journal.');
  const ids = new Set<string>();
  const latest = new Map<string, string>();
  const journal = value as unknown as Journal;
  for (const item of value.evidence as unknown[]) {
    requireValue(isObject(item) && isHash(item.id) && hasFields(item, ['subject', 'checkedOn', 'actor', 'note'])
      && validDate(item.checkedOn) && item.independence === 'system-independent'
      && (item.kind === 'shelf-check' ? isEnum(item.result, ['present', 'absent'])
        : item.kind === 'borrower-confirmation' && isEnum(item.result, ['confirmed-out', 'confirmed-returned'])
          && (item.confirmedItem === undefined || hasText(item.confirmedItem))
          && (item.confirmedIssueDate === undefined || (hasText(item.confirmedIssueDate) && validDate(item.confirmedIssueDate)))),
      'Invalid independent evidence record.');
    const { id, ...payload } = item;
    requireValue(!ids.has(id) && await digest(payload) === id, 'An evidence record has a mismatched or duplicate ID.');
    ids.add(id);
  }
  for (const item of value.policies as unknown[]) {
    requireValue(isObject(item) && isHash(item.id) && !ids.has(item.id) && item.kind === 'exclude-unreferenced-deleted'
      && hasFields(item, ['actor', 'rationale']), 'Invalid exclusion policy record.');
    ids.add(item.id);
  }
  for (const item of value.decisions as unknown[]) {
    requireValue(isObject(item) && hasFields(item, ['subject', 'actor', 'rationale', 'recordedAt', 'dependencySnapshot'])
      && isEnum(item.code, issueCodes) && isEnum(item.role, ['catalogue', 'loans', 'report']) && isHash(item.id)
      && isHash(item.issueKey) && isHash(item.basisDigest) && isHash(item.dependencyDigest) && !ids.has(item.id)
      && Array.isArray(item.citations) && item.citations.length > 0 && item.citations.every(validCitation)
      && Array.isArray(item.outcomes) && item.outcomes.every((outcome: unknown) => isObject(outcome) && validRowKey(outcome.key)
        && isEnum(outcome.outcome, outcomes) && (outcome.item === undefined || hasText(outcome.item))
        && (outcome.closedByEvidence === undefined || outcome.closedByEvidence === true))
      && (item.nextAction === undefined || hasText(item.nextAction)), 'Invalid decision event.');
    const { id, ...payload } = item;
    requireValue(item.supersedes === latest.get(item.issueKey) && await digest([item.code, item.role, item.subject]) === item.issueKey,
      'Decision history has an invalid supersession chain.');
    let snapshot: unknown;
    try { snapshot = JSON.parse(item.dependencySnapshot); }
    catch { throw new Error('Invalid recorded decision dependencies.'); }
    requireValue(isObject(snapshot) && Array.isArray(snapshot.rows)
      && snapshot.rows.every((row: unknown) => row === null || (isObject(row) && validRowKey(row.key))),
      'Invalid recorded decision dependencies.');
    requireValue(await sha256(textBytes.encode(item.dependencySnapshot)) === item.dependencyDigest && await digest(payload) === id,
      'Decision data has a mismatched fingerprint.');
    ids.add(id);
    latest.set(item.issueKey, id);
  }
  for (const item of journal.decisions) {
    requireValue(item.citations.every((citation) => citation.kind === 'evidence'
      ? journal.evidence.some(({ id }) => id === citation.id) : citation.kind === 'policy'
        ? journal.policies.some(({ id }) => id === citation.id) : true), 'A decision cites an absent event.');
  }
  return journal;
}

export async function journalDigest(basis: ReleaseBasis, journal: Journal) {
  return decisionHead({ prepared: basis.prepared }, journal);
}

