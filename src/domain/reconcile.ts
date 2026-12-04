import { compareControl } from './control-comparison.ts';
import type { CompareControlResult, DifferenceCode } from './control-comparison.ts';
import { decisionEvidence, decisionHead, dependencySnapshot, equivalentReportDependencies } from './decision-dependencies.ts';
import { sha256 } from './digests.ts';
import { reviewLimits } from './review-limits.ts';
import { validateDecision } from './decision-validation.ts';
import { inScope, issueIdentity, openAt, overrideSeed, sourceIssues, unreferencedDeleted } from './review-rules.ts';
import type { Decision, DisposedRow, Issue, IssueSeed, Journal, ReviewBase, RowKey } from './review-types.ts';

const diffText: Record<DifferenceCode, string> = {
  ATTRIBUTE_MISMATCH: 'The printed item code or date differs from the accepted row.',
  NOT_ON_REPORT: 'This loan was open at control but is absent from the report.',
  REPORT_LINE_UNMATCHED: 'This printed line has no eligible physical loan row.',
  AGGREGATE_MISMATCH: 'The printed total differs from the comparable count.',
  SCOPE_INCOMPARABLE: 'The printed branch or control date differs from the case scope.',
};
export type SampleReason = 'Held row' | 'Code-page risk' | 'Date-policy risk' | 'Post-control issue date' | 'Deterministic draw';

export interface ReviewRun {
  basisDigest: string;
  decisionSetDigest: string;
  rows: DisposedRow[];
  issues: Issue[];
  loans: { accepted: number; historical: number; excluded: number; held: number };
  catalogue: { accepted: number; excluded: number; held: number };
  control: Omit<CompareControlResult, 'state'> & { state: CompareControlResult['state'] | 'explained'; count: number;
    possible: [number, number]; explained: number; cohort: RowKey[] };
  rollForward: { opening: number; issued: RowKey[]; returned: RowKey[]; closedByEvidence: RowKey[]; closing: number };
  carried: number;
  label: 'Source-only' | 'Reviewed with holds' | 'Reviewed, aggregate only' | 'Reviewed and reconciled';
  limits: string[];
  sample: RowKey[];
  sampleReasons: ReadonlyMap<RowKey, SampleReason[]>;
}

export function canOverrideRow(base: ReviewBase, run: ReviewRun, key: RowKey): boolean {
  const row = base.rowIndex.get(key);
  // A memo notice describes a stale citation. The reviewer can replace it with other evidence.
  return !!row && inScope(base, row) && !run.issues.some((issue) =>
    issue.role !== 'report' && issue.code !== 'ROW_OVERRIDE' && issue.code !== 'MEMO_PAIRING_UNVERIFIED' && issue.state !== 'info'
    && issue.state !== 'retired' && issue.rows.includes(key));
}

export async function reconcile(base: ReviewBase, journal: Journal): Promise<ReviewRun> {
  const decisionSetDigest = await decisionHead(base, journal);
  const latest = new Map(journal.decisions.map((decision) => [decision.issueKey, decision]));
  const eligible = unreferencedDeleted(base);
  const seeds = sourceIssues(base);
  const rowsWithIssues = new Set(seeds.flatMap(({ rows }) => rows));
  for (const decision of latest.values()) {
    if (decision.code !== 'ROW_OVERRIDE') continue;
    const row = base.rowIndex.get(decision.subject as RowKey);
    if (row && inScope(base, row) && !rowsWithIssues.has(row.key)) seeds.push(overrideSeed(row));
  }
  async function evaluate(seed: IssueSeed): Promise<Issue> {
    const key = await issueIdentity(seed);
    if (seed.info) return { ...seed, key, state: 'info' };
    const decision = latest.get(key);
    if (!decision) return { ...seed, key, state: 'open' };
    const snapshot = dependencySnapshot(base, journal, seed, decision.outcomes, decision.citations, eligible);
    const currentDependencyDigest = await sha256(new TextEncoder().encode(snapshot));
    const equivalent = decision.dependencyDigest !== currentDependencyDigest && equivalentReportDependencies(base, decision, snapshot);
    const matches = decision.dependencyDigest === currentDependencyDigest || equivalent;
    let validationProblem: string | undefined;
    if (matches) {
      try { validateDecision(base, journal, seed, decision, eligible, equivalent); }
      catch (error) { validationProblem = error instanceof Error ? error.message : 'The decision could not be validated.'; }
    }
    const state = !matches || validationProblem ? 'stale'
      : decision.outcomes.some(({ outcome }) => outcome === 'hold') ? 'held' : 'resolved';
    return { ...seed, key, state, decision, currentDependencyDigest: matches ? decision.dependencyDigest : currentDependencyDigest,
      description: validationProblem ? seed.description + ' The recorded decision needs review. ' + validationProblem : seed.description,
      currentDependencySnapshot: !matches ? snapshot : undefined };
  }
  const issues = await Promise.all(seeds.map(evaluate));
  const byRow = new Map<RowKey, Issue[]>();
  for (const issue of issues) {
    for (const key of issue.rows) {
      const rowIssues = byRow.get(key) ?? [];
      rowIssues.push(issue);
      byRow.set(key, rowIssues);
    }
    if (issue.state === 'stale' && issue.decision?.citations.some((citation) => citation.kind === 'memo'
        && !decisionEvidence(base, journal, citation))) {
      issues.push({
        code: 'MEMO_PAIRING_UNVERIFIED', role: issue.role, subject: issue.subject, rows: issue.rows,
        description: 'The cited memo pairing needs confirmation.', key: issue.key + '/memo', state: 'open', blocking: true,
      });
    }
  }

  const { controlDate, cutoverDate } = base.prepared.scope;
  const loans = { accepted: 0, historical: 0, excluded: 0, held: 0 };
  const catalogue = { accepted: 0, excluded: 0, held: 0 };
  const rows: DisposedRow[] = base.rows.map((row) => {
    const associated = byRow.get(row.key) ?? [];
    const outcomes = associated.filter(({ state }) => state === 'resolved' || state === 'held')
      .flatMap(({ decision }) => decision?.outcomes.filter(({ key }) => key === row.key) ?? []);
    const excluded = !inScope(base, row) || outcomes.some(({ outcome }) => outcome === 'exclude');
    const held = associated.some((issue) => issue.blocking && (issue.state === 'stale' || issue.state === 'open'
      || issue.decision?.outcomes.some(({ key, outcome }) => key === row.key && outcome === 'hold')));
    const closed = outcomes.some(({ closedByEvidence }) => closedByEvidence);
    const disposition = excluded ? 'excluded' : held ? 'held' : row.role === 'catalogue' ? 'accepted'
      : !closed && openAt(row, cutoverDate) ? 'accepted-open' : 'historical';
    if (row.role === 'loans') loans[disposition === 'accepted-open' || disposition === 'accepted' ? 'accepted' : disposition]++;
    else catalogue[disposition === 'accepted-open' || disposition === 'historical' ? 'accepted' : disposition]++;
    return { ...row, disposition, effectiveItem: outcomes.find(({ item }) => item)?.item ?? row.item,
      effectiveReturnState: closed && disposition === 'historical' ? 'closed-by-evidence' : row.returnState, corroboration: 'none' };
  });

  // Cohort membership is computed from dates even for loans returned by cutover.
  const loanRows = rows.filter(({ role }) => role === 'loans');
  const isIncluded = (row: DisposedRow) => row.disposition === 'accepted-open' || row.disposition === 'historical';
  const lines = base.lines.filter((line) => line.kind === 'loan');
  const reportLoanIds = new Set(lines.map(({ loanId }) => loanId));
  const cohort = loanRows.filter((row) => isIncluded(row) && openAt(row, controlDate)
    && (row.effectiveReturnState !== 'closed-by-evidence'
      || (base.prepared.scopeComparison === 'equal' && !!row.id && reportLoanIds.has(row.id))));
  const held = loanRows.filter((row) => row.disposition === 'held' && openAt(row, controlDate));
  const closedByEvidence = cohort.filter((row) => row.effectiveReturnState === 'closed-by-evidence').map(({ key }) => key);
  const total = base.lines.find((line) => line.kind === 'total');
  const compared = compareControl({
    provided: base.prepared.control.kind === 'report', comparable: base.prepared.scopeComparison === 'equal',
    loans: cohort.map((row) => ({ id: row.id!, item: row.effectiveItem!, date: row.issueDate!, ordinal: row.ordinal })),
    held: held.filter((row) => row.id).map((row) => ({ id: row.id!, ordinal: row.ordinal })), lines, total: total?.total,
  });
  const loanByOrdinal = new Map(loanRows.map((row) => [row.ordinal, row]));
  const comparisonIssues = await Promise.all(compared.differences.map((difference) => evaluate({
    code: difference.code, role: 'report', subject: difference.subject,
    rows: difference.ordinals.map((ordinal) => ('loans:' + ordinal) as RowKey),
    description: diffText[difference.code], blocking: false, effectiveItems: difference.ordinals.map((ordinal) => loanByOrdinal.get(ordinal)?.effectiveItem),
    lineIds: difference.code === 'AGGREGATE_MISMATCH' && total ? [total.id] : difference.lineIds,
  })));
  issues.push(...comparisonIssues);
  const explained = comparisonIssues.filter(({ state }) => state === 'resolved');
  const matched = new Set(compared.matchedOrdinals);
  const independentlyConfirmed = new Set(explained.flatMap(({ rows }) => rows));
  for (const row of cohort) {
    if (matched.has(row.ordinal)) row.corroboration = 'row-keyed';
    else if (independentlyConfirmed.has(row.key)) row.corroboration = 'independent';
    else if (compared.level === 'aggregate') row.corroboration = 'aggregate';
  }

  const issued = loanRows.filter((row) => isIncluded(row) && row.effectiveReturnState !== 'closed-by-evidence' && row.issueDate && row.issueDate > controlDate).map((row) => row.key);
  const returned = loanRows.filter((row) => isIncluded(row) && row.returnDate && row.returnDate > controlDate
    && row.returnDate <= cutoverDate).map((row) => row.key);
  for (const key of issued) issues.push(await evaluate({ code: 'POST_CONTROL_MOVEMENT', role: 'loans',
    subject: base.rowIndex.get(key)?.id ?? key, rows: [key], description: 'Issued after the control date.', blocking: false, info: true }));
  const activeKeys = new Set(issues.map(({ key }) => key));
  for (const decision of latest.values()) {
    if (!activeKeys.has(decision.issueKey)) issues.push(retired(decision));
  }
  const covered = new Set(cohort.map((row) => row.id));
  const possible = new Set(held.filter((row) => !covered.has(row.id)).map((row) => row.id ?? row.key));
  const state = compared.state === 'discrepant' && !compared.pending.length && explained.length === comparisonIssues.length
    ? 'explained' : compared.state;
  const unresolved = issues.some(({ state }) => state === 'open' || state === 'held' || state === 'stale');
  const label = compared.level === 'source-only' ? 'Source-only'
    : unresolved || state === 'discrepant' || loans.held || catalogue.held ? 'Reviewed with holds'
    : compared.level === 'aggregate' ? 'Reviewed, aggregate only' : 'Reviewed and reconciled';
  const limits = reviewLimits(base.prepared, compared.level, {
    closures: loanRows.some((row) => row.effectiveReturnState === 'closed-by-evidence'),
    issued: issued.length,
    omissions: explained.filter(({ code }) => code === 'NOT_ON_REPORT').length,
  });
  const flaggedItems = new Set(rows.filter(({ role, highBitUndeclared }) => role === 'catalogue' && highBitUndeclared).map(({ item }) => item));
  const sampleReasons = new Map<RowKey, SampleReason[]>(rows.filter(({ disposition }) => disposition === 'held')
    .map(({ key }) => [key, ['Held row']]));
  const drawn: DisposedRow[] = [];
  for (const row of loanRows.filter(({ disposition }) => disposition === 'accepted-open')) {
    const reasons: SampleReason[] = [];
    if (row.highBitUndeclared || flaggedItems.has(row.effectiveItem)) reasons.push('Code-page risk');
    if (base.policySensitive.has(row.ordinal)) reasons.push('Date-policy risk');
    if (row.issueDate && row.issueDate > controlDate) reasons.push('Post-control issue date');
    if (reasons.length) sampleReasons.set(row.key, reasons);
    else drawn.push(row);
  }
  const ranked: { key: RowKey; hash: string }[] = [];
  for (let offset = 0; offset < drawn.length; offset += 128) {
    ranked.push(...await Promise.all(drawn.slice(offset, offset + 128).map(async ({ key, id }) => ({
      key, hash: await sha256(new TextEncoder().encode(base.basisDigest + decisionSetDigest + id)),
    }))));
  }
  ranked.sort((a, b) => a.hash < b.hash ? -1 : a.hash > b.hash ? 1 : 0);
  for (const row of ranked.slice(0, 2)) sampleReasons.set(row.key, ['Deterministic draw']);
  return { basisDigest: base.basisDigest, decisionSetDigest, rows, issues, loans, catalogue,
    control: { ...compared, state, count: cohort.length, cohort: cohort.map(({ key }) => key),
      possible: [cohort.length, cohort.length + possible.size], explained: explained.length },
    rollForward: { opening: cohort.length, issued, returned, closedByEvidence, closing: loans.accepted },
    label, limits, sample: [...sampleReasons.keys()], sampleReasons,
    carried: issues.filter(({ state, decision }) => (state === 'resolved' || state === 'held')
      && decision && decision.basisDigest !== base.basisDigest).length,
  };
}

function retired(decision: Decision): Issue {
  return { key: decision.issueKey, role: decision.role, subject: decision.subject, code: decision.code,
    rows: decision.outcomes.map(({ key }) => key), description: 'This issue no longer applies on the current basis.',
    state: 'retired', blocking: false, decision };
}




