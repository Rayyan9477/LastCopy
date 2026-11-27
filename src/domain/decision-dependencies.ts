import { canonicalJson, digest, reviewRulesVersion } from './digests.ts';
import type { Citation, IssueSeed, Journal, ReviewBase, ReviewRow, RowDecision, RowKey } from './review-types.ts';
import { inScope, openAt, unreferencedDeleted } from './review-rules.ts';

const cutoverRules = new Set<IssueSeed['code']>([
  'DUPLICATE_LOAN_ID', 'ORPHAN_LOAN', 'DELETED_ROW', 'POLICY_SENSITIVE', 'DATE_IMPLAUSIBLE',
]);
const controlRules = new Set<IssueSeed['code']>([
  'DUPLICATE_LOAN_ID', 'ORPHAN_LOAN', 'DELETED_ROW', 'POLICY_SENSITIVE', 'NOT_ON_REPORT', 'ATTRIBUTE_MISMATCH',
]);

function byId(a: { id: string }, b: { id: string }) {
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}
export function decisionHead(base: Pick<ReviewBase, 'prepared'>, journal: Journal) {
  return digest({
    decisions: [...journal.decisions].sort(byId), evidence: [...journal.evidence].sort(byId), policies: [...journal.policies].sort(byId),
    pairingConfirmations: base.prepared.sources.flatMap(({ role, memo }) => memo?.state === 'confirmed' ? [{ role, ...memo }] : []),
  });
}

function citedRow(row: ReviewRow) {
  return { key: row.key, raw: row.rawSha256, range: row.locator.byteRange, id: row.id, item: row.item, branch: row.branch,
    borrower: row.borrower, issueDate: row.issueDate, returnDate: row.returnDate, returnState: row.returnState,
    deleted: row.deleted, beyondDeclared: row.beyondDeclared, missing: row.missing };
}

export function decisionEvidence(base: ReviewBase, journal: Journal, citation: Citation) {
  switch (citation.kind) {
    case 'row': {
      const row = base.rowIndex.get(citation.key);
      return row && citedRow(row);
    }
    case 'memo': {
      const row = base.rowIndex.get(citation.key);
      const pairing = base.prepared.sources.find(({ role }) => role === row?.role)?.memo;
      return row?.memo?.text && pairing?.state === 'confirmed' && pairing.hash === row.memo.locator.sourceSha256
        ? { digest: row.memo.digest, range: row.memo.locator.byteRange, text: row.memo.text,
            checked: pairing.checked && { actor: pairing.checked.actor, range: pairing.checked.locator.byteRange,
              ordinal: pairing.checked.locator.recordOrdinal } } : undefined;
    }
    case 'line': return base.lines.find(({ id }) => id === citation.id);
    case 'report-absence': {
      const { branch, controlDate } = base.prepared.scope;
      return base.prepared.scopeComparison === 'equal'
        && base.lines.some(({ kind }) => kind === 'loan')
        && !base.lines.some((line) => line.kind === 'loan' && line.loanId === citation.loanId)
        ? { loan: citation.loanId, branch, controlDate, report: base.prepared.control.kind === 'report' && base.prepared.control.hash }
        : undefined;
    }
    case 'evidence': return journal.evidence.find(({ id }) => id === citation.id);
    case 'policy': return journal.policies.find(({ id }) => id === citation.id);
  }
}

export function decisionDependencyInput(
  base: ReviewBase, journal: Journal, issue: IssueSeed, outcomes: RowDecision[], citations: Citation[],
  eligible: ReadonlySet<RowKey> = unreferencedDeleted(base),
) {
  const keys = new Set(issue.rows);
  if (issue.candidate) keys.add(issue.candidate);
  for (const outcome of outcomes) {
    if (!outcome.item) continue;
    for (const row of base.rows) {
      if (row.role === 'catalogue' && row.item === outcome.item && row.deleted === false && inScope(base, row)) keys.add(row.key);
    }
  }
  const { branch, controlDate, cutoverDate } = base.prepared.scope;
  const loans = issue.role !== 'catalogue';
  const mapping = base.prepared.sources.find(({ role }) => role === issue.role)?.mapping;
  return {
    version: reviewRulesVersion, issue: [issue.code, issue.role, issue.subject], branch,
    controlDate: loans && controlRules.has(issue.code) ? controlDate : undefined,
    cutoverDate: loans && cutoverRules.has(issue.code) ? cutoverDate : undefined,
    codePage: issue.code === 'VALUE_UNKNOWN' ? mapping?.codePage : undefined,
    returnConvention: issue.code === 'VALUE_UNKNOWN' && mapping?.role === 'loans' ? mapping.noRecordedReturn : undefined,
    datePolicies: issue.code === 'POLICY_SENSITIVE' ? base.datePolicies : undefined,
    aliasOpenAtCutover: issue.code === 'ITEM_ALIAS' ? outcomes.filter(({ outcome }) => outcome.startsWith('accept'))
      .map(({ key }) => { const row = base.rowIndex.get(key); return !!row && openAt(row, cutoverDate); }) : undefined,
    rows: [...keys].sort().map((key) => {
      const row = base.rowIndex.get(key);
      return row && citedRow(row);
    }),
    effectiveItems: issue.effectiveItems,
    evidence: citations.map((citation) => ({ citation, value: decisionEvidence(base, journal, citation),
      applies: citation.kind === 'policy' ? issue.rows.every((key) => eligible.has(key)) : undefined })),
    reportLines: issue.lineIds?.map((id) => base.lines.find((line) => line.id === id) ?? null),
    outcomes,
  };
}

export function dependencySnapshot(base: ReviewBase, journal: Journal, issue: IssueSeed, outcomes: RowDecision[], citations: Citation[],
  eligible?: ReadonlySet<RowKey>) {
  return canonicalJson(decisionDependencyInput(base, journal, issue, outcomes, citations, eligible));
}


