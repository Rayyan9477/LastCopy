import { canonicalJson, digest, reviewRulesVersion } from './digests.ts';
import type { Citation, Decision, IssueSeed, Journal, ReviewBase, ReviewRow, RowDecision, RowKey } from './review-types.ts';
import type { ControlLine } from '../evidence/control-lines.ts';
import { isHash, isObject } from '../persistence/validation.ts';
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

// Match typed evidence only when a different report has been confirmed. Keep the historical
// dependency snapshot as authored and let the new basis bind the replacement source and coordinates.
export function equivalentReportDependencies(base: ReviewBase, decision: Decision, currentSnapshot: string): boolean {
  const { control, scopeComparison } = base.prepared;
  if (control.kind !== 'report' || scopeComparison !== 'equal' || decision.basisDigest === base.basisDigest) return false;
  if (!decision.citations.some(({ kind }) => kind === 'line' || kind === 'report-absence')
      && decision.role !== 'report') return false;
  const current = JSON.parse(currentSnapshot) as ReturnType<typeof decisionDependencyInput>;
  const previous: unknown = JSON.parse(decision.dependencySnapshot);
  if (!isObject(previous) || !Array.isArray(previous.evidence)) return false;

  function replacement(old: unknown): ControlLine | undefined {
    if (!isObject(old) || !isHash(old.reportHash)
        || old.independence !== 'parser-independent' || typeof old.confirmedBy !== 'string' || !old.confirmedBy.trim()) return;
    const candidates = base.lines.filter((line) => line.reportHash === controlHash
      && (line.kind === 'total' ? old.kind === 'total' : old.kind === 'loan' && old.loanId === line.loanId));
    if (candidates.length !== 1) return;
    const [line] = candidates;
    if (old.reportHash === controlHash && (old.id !== line.id || old.page !== line.page
        || canonicalJson(old.region) !== canonicalJson(line.region))) return;
    if (line.kind === 'total' ? old.total === line.total : old.item === line.item && old.issueDate === line.issueDate) return line;
  }

  const controlHash = control.hash;
  const oldEvidence: unknown[] = previous.evidence;
  const evidence = current.evidence.map((entry, index) => {
    const old = oldEvidence[index];
    if (!isObject(old) || !isObject(old.value) || canonicalJson(old.citation) !== canonicalJson(entry.citation)) return entry;
    const { citation, value } = entry;
    if (citation.kind === 'line' && old.value.id === citation.id && replacement(old.value)) return { ...entry, value: old.value };
    if (citation.kind === 'report-absence' && value && 'report' in value && value.report === controlHash
        && isHash(old.value.report) && old.value.report !== controlHash && value.loan === old.value.loan
        && value.branch === old.value.branch && value.controlDate === old.value.controlDate) {
      return { ...entry, value: { ...value, report: old.value.report } };
    }
    return entry;
  });
  const previousLines = Array.isArray(previous.reportLines) ? previous.reportLines as unknown[] : [];
  const reportLines = current.reportLines?.map((line, index) => {
    const old = previousLines[index];
    return line && replacement(old)?.id === line.id ? old : line;
  });
  return canonicalJson({ ...current, evidence, reportLines }) === decision.dependencySnapshot;
}


