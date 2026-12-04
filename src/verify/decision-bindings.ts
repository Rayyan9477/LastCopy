import { issueIdentity } from '../domain/review-rules.ts';
import { normalizeItemAlias } from '../domain/normalize.ts';
import type { Decision, IssueCode, Journal, RowKey } from '../domain/review-types.ts';
import type { BusinessRecords } from '../export/records.ts';
import type { ReleaseBasis } from '../persistence/case-basis.ts';
import { isObject, requireValue } from '../persistence/validation.ts';

type TypedRow = BusinessRecords['catalogue'][number] | BusinessRecords['loans'][number];

function validateActiveDependencies(decision: Decision, basis: ReleaseBasis, rows: ReadonlyMap<RowKey, TypedRow>) {
  const snapshot: unknown = JSON.parse(decision.dependencySnapshot);
  const { scope, sources } = basis.prepared;
  requireValue(isObject(snapshot) && snapshot.branch === scope.branch
    && (snapshot.controlDate === undefined || snapshot.controlDate === scope.controlDate)
    && (snapshot.cutoverDate === undefined || snapshot.cutoverDate === scope.cutoverDate)
    && Array.isArray(snapshot.rows) && snapshot.rows.every((record: unknown) => {
      if (record === null) return true;
      if (!isObject(record) || typeof record.key !== 'string' || !isObject(record.range)) return false;
      const row = rows.get(record.key as RowKey);
      const range = row?.locators[0].byteRange;
      return row && range && record.raw === row.sourceRowSha256 && record.deleted === row.sourceDeleted
        && record.beyondDeclared === row.beyondDeclared && record.range.start === range.start && record.range.length === range.length;
    }), 'An active decision has stale archive or scope dependencies.');
  requireValue(decision.citations.every((citation) => citation.kind !== 'memo' || sources.some(({ role, memo }) =>
    citation.key.startsWith(role + ':') && memo?.state === 'confirmed')), 'An active decision cites an unconfirmed memo pairing.');
  return snapshot.rows;
}

function snapshotItem(rows: readonly unknown[], key: RowKey) {
  const row = rows.find((entry) => isObject(entry) && entry.key === key);
  return isObject(row) && typeof row.item === 'string' ? row.item : undefined;
}

function validateSourceIssueCoverage(
  rows: Iterable<TypedRow>, records: BusinessRecords, basis: ReleaseBasis, rawAliasItems: ReadonlyMap<RowKey, string>,
) {
  const { branch, cutoverDate } = basis.prepared.scope;
  const scoped = [...rows].filter((row) => row.branch === null || row.branch === branch);
  const known = new Map<RowKey, Set<IssueCode>>();
  for (const entry of records.exceptions) {
    if (entry.kind !== 'issue' || entry.role === 'report' || entry.state === 'retired' || entry.state === 'info') continue;
    for (const key of entry.rows) {
      if (!key.startsWith(entry.role + ':')) continue;
      const codes = known.get(key) ?? new Set<IssueCode>();
      codes.add(entry.code);
      known.set(key, codes);
    }
  }
  const exactItems = new Map<string, number>();
  const aliases = new Map<string, number>();
  const loanIds = new Map<string, number>();
  for (const row of scoped) {
    if (row.kind === 'catalogue' && row.itemCode && row.sourceDeleted === false && !row.beyondDeclared) {
      exactItems.set(row.itemCode, (exactItems.get(row.itemCode) ?? 0) + 1);
      const normalized = normalizeItemAlias(row.itemCode);
      aliases.set(normalized, (aliases.get(normalized) ?? 0) + 1);
    }
    if (row.kind === 'loan' && row.loanId) loanIds.set(row.loanId, (loanIds.get(row.loanId) ?? 0) + 1);
  }
  const referencedCodes = new Set<string>();
  for (const loan of records.loans) {
    const item = rawAliasItems.get(loan.key) ?? loan.itemCode;
    if (item) referencedCodes.add(normalizeItemAlias(item));
  }
  const catalogueHasBranch = basis.prepared.sources.some(({ mapping }) => mapping.role === 'catalogue' && !!mapping.fields.branch);
  for (const row of scoped) {
    const codes = known.get(row.key);
    const requireIssue = (code: IssueCode) => requireValue(codes?.has(code), row.key + ' omits a required ' + code + ' issue.');
    if (row.beyondDeclared) requireIssue('ROW_BEYOND_DECLARED_COUNT');
    if (row.sourceDeleted === true) requireIssue('DELETED_ROW');
    const deletionCanCoverBranch = row.kind === 'catalogue' && row.sourceDeleted === true && !row.beyondDeclared
      && row.itemCode && !referencedCodes.has(normalizeItemAlias(row.itemCode));
    const missing = !row.itemCode || row.sourceDeleted === null || (row.kind === 'catalogue'
      ? catalogueHasBranch && !row.branch && !deletionCanCoverBranch
      : !row.loanId || !row.branch || !row.borrowerRef || !row.issueDate || row.returnState === 'unknown');
    if (missing) requireIssue('VALUE_UNKNOWN');
    if (row.kind !== 'loan') continue;
    if (row.loanId && (loanIds.get(row.loanId) ?? 0) > 1) requireIssue('DUPLICATE_LOAN_ID');
    if ((row.issueDate && row.issueDate > cutoverDate) || (row.returnDate && row.returnDate > cutoverDate)
        || (row.issueDate && row.returnDate && row.returnDate < row.issueDate)) requireIssue('DATE_IMPLAUSIBLE');
    // The source issue was generated against the archived item, before applying the alias.
    const sourceItem = rawAliasItems.get(row.key) ?? row.itemCode;
    if (sourceItem && exactItems.get(sourceItem) !== 1) {
      const candidates = aliases.get(normalizeItemAlias(sourceItem));
      requireValue(candidates === 1 ? codes?.has('ITEM_ALIAS') || codes?.has('ORPHAN_LOAN') : codes?.has('ORPHAN_LOAN'),
        row.key + ' omits an unresolved catalogue match issue.');
    }
  }
}

export async function validateDecisionBindings(records: BusinessRecords, basis: ReleaseBasis, journal: Journal) {
  const active = new Map(journal.decisions.map((decision) => [decision.issueKey, decision]));
  const rows = new Map([...records.catalogue, ...records.loans].map((row) => [row.key, row]));
  const seen = new Set<string>();
  const held = new Set<RowKey>();
  const excluded = new Set<RowKey>();
  const accepting = new Set<RowKey>();
  const closures = new Map<RowKey, { decision: Decision; shelfItem: string | null }[]>();
  const rawAliasItems = new Map<RowKey, string>();
  const issueKeys = new Set(records.exceptions.flatMap((entry) => entry.kind === 'issue' ? [entry.issueKey] : []));
  const refs = new Map<RowKey, Set<string>>();
  function addReference(key: RowKey, id: string) {
    const current = refs.get(key) ?? new Set<string>();
    current.add(id);
    refs.set(key, current);
  }
  for (const decision of journal.decisions) for (const { key } of decision.outcomes) addReference(key, decision.id);
  for (const issue of records.exceptions) {
    if (issue.kind !== 'issue') continue;
    const decision = active.get(issue.issueKey);
    const memoNotice = issue.code === 'MEMO_PAIRING_UNVERIFIED' && issue.issueKey.endsWith('/memo')
      && issue.state === 'open' && !decision;
    requireValue(memoNotice || issue.issueKey === await issueIdentity(issue), 'An issue key differs from its code, role or subject.');
    requireValue(issue.decisionRef === (decision?.id ?? null), 'An issue does not reference the latest recorded decision.');
    if (decision) {
      seen.add(decision.id);
      requireValue(decision.code === issue.code && decision.subject === issue.subject && decision.role === issue.role,
        'An issue contradicts its recorded decision identity.');
      requireValue(issue.reason === decision.rationale && issue.nextAction === (decision.nextAction ?? null),
        'An issue reason or next action contradicts its recorded decision.');
    }
    if (issue.state === 'retired') {
      requireValue(decision && (issue.role === 'report' || decision.basisDigest !== basis.basisDigest),
        'An active source decision cannot be marked retired on its own basis.');
      continue;
    }
    if (decision) for (const key of issue.rows) addReference(key, decision.id);
    if (issue.state === 'info') {
      requireValue(issue.code === 'POST_CONTROL_MOVEMENT' && !decision, 'An actionable issue cannot be marked informational.');
      continue;
    }
    if (issue.state === 'open' || issue.state === 'stale') {
      requireValue(issue.state === 'open' ? !decision : !!decision, 'An issue state contradicts its recorded decision.');
      if (issue.role !== 'report') for (const key of issue.rows) held.add(key);
      if (issue.role !== 'report' && issue.state === 'stale' && decision?.citations.some((citation) => citation.kind === 'memo'
        && !basis.prepared.sources.some(({ role, memo }) => citation.key.startsWith(role + ':') && memo?.state === 'confirmed'))) {
        requireValue(issueKeys.has(issue.issueKey + '/memo'), 'A stale decision omits its unconfirmed memo notice.');
      }
      continue;
    }
    requireValue(decision && issue.state === (decision.outcomes.some(({ outcome }) => outcome === 'hold') ? 'held' : 'resolved'),
      'An issue disposition contradicts its recorded decision.');
    const snapshotRows = validateActiveDependencies(decision, basis, rows);
    if (issue.role !== 'report') {
      const rowKeys = new Set(issue.rows);
      requireValue(rowKeys.size === issue.rows.length && rowKeys.size === decision.outcomes.length
        && decision.outcomes.every(({ key }) => rowKeys.has(key)), 'A source decision does not account for every issue row.');
    }
    for (const { key, outcome, item, closedByEvidence } of decision.outcomes) {
      if (outcome === 'hold') held.add(key);
      else if (outcome === 'exclude') excluded.add(key);
      else {
        accepting.add(key);
        const source = rows.get(key);
        if (source?.kind === 'loan') {
          requireValue(decision.code !== 'DATE_IMPLAUSIBLE', key + ' has an accepting decision for implausible dates.');
          if (!closedByEvidence) {
            // Another decision can close a loan administratively. The source still has no recorded return date.
            const cutover = basis.prepared.scope.cutoverDate;
            const open = !!source.issueDate && source.issueDate <= cutover
              && (source.returnState === 'none-recorded' || source.returnState === 'closed-by-evidence'
                || (!!source.returnDate && source.returnDate > cutover));
            requireValue((outcome === 'accept-open') === open, key + ' accepting decision conflicts with the current cutover date.');
          }
        }
        const rawItem = item || closedByEvidence ? snapshotItem(snapshotRows, key) : undefined;
        if (decision.code === 'ITEM_ALIAS' && item && rawItem) rawAliasItems.set(key, rawItem);
        if (closedByEvidence) {
          const decisions = closures.get(key) ?? [];
          decisions.push({ decision, shelfItem: item ?? rawItem ?? rows.get(key)?.itemCode ?? null });
          closures.set(key, decisions);
        }
      }
    }
  }
  requireValue([...active.values()].every(({ id }) => seen.has(id)), 'The release omits an issue with a recorded decision.');

  validateSourceIssueCoverage(rows.values(), records, basis, rawAliasItems);
  for (const row of rows.values()) {
    const expectedRefs = refs.get(row.key) ?? new Set<string>();
    requireValue(row.decisionRefs.length === expectedRefs.size && row.decisionRefs.every((id) => expectedRefs.has(id)),
      row.key + ' decision references disagree with the journal.');
    const isExcluded = (row.branch !== null && row.branch !== basis.prepared.scope.branch) || excluded.has(row.key);
    const isHeld = held.has(row.key) && !isExcluded;
    requireValue((row.disposition === 'excluded') === isExcluded && (row.disposition === 'held') === isHeld,
      row.key + ' disposition contradicts the recorded decisions or scope.');
    requireValue(isHeld || isExcluded || row.sourceDeleted === false || accepting.has(row.key),
      row.key + ' lacks an accepting decision for its deletion flag.');
    if (row.kind === 'loan' && !isHeld && !isExcluded) {
      requireValue(row.loanId && row.itemCode && row.branch && row.issueDate && row.returnState !== 'unknown',
        row.key + ' lacks concluded loan identity or dates.');
      const cutover = basis.prepared.scope.cutoverDate;
      const open = row.issueDate <= cutover && (row.returnState === 'none-recorded' || (!!row.returnDate && row.returnDate > cutover));
      requireValue(row.disposition === (open ? 'accepted-open' : 'historical'), row.key + ' disposition differs from its cutover dates.');
    }
  }
  const evidence = new Map(journal.evidence.map((entry) => [entry.id, entry]));
  for (const row of records.loans) {
    const decisions = closures.get(row.key);
    const closed = row.disposition === 'historical' && !!decisions?.length;
    requireValue((row.returnState === 'closed-by-evidence') === closed, row.key + ' return state contradicts the recorded decision.');
    if (!closed) continue;
    requireValue(row.returnDate === null && row.issueDate && decisions!.every(({ decision, shelfItem }) => decision.citations.some((citation) => {
      const proof = citation.kind === 'evidence' && evidence.get(citation.id);
      return proof && proof.checkedOn >= row.issueDate! && (proof.kind === 'shelf-check'
        ? proof.subject === shelfItem && proof.result === 'present'
        : proof.subject === row.loanId && proof.result === 'confirmed-returned');
    })), row.key + ' administrative closure lacks relevant independent evidence.');
  }
}
