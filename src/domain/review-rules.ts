import { digest } from './digests.ts';
import { normalizeItemAlias } from './normalize.ts';
import type { IssueCode, IssueSeed, ReviewBase, ReviewRow, RowKey } from './review-types.ts';

export const inScope = (base: ReviewBase, row: ReviewRow) => !row.branch || row.branch === base.prepared.scope.branch;
export const openAt = (row: ReviewRow, date: string) => !!row.issueDate && row.issueDate <= date
  && (row.returnState === 'none-recorded' || (!!row.returnDate && row.returnDate > date));
export const issueIdentity = (seed: Pick<IssueSeed, 'code' | 'role' | 'subject'>) =>
  digest([seed.code, seed.role, seed.subject]);

export function overrideSeed(row: ReviewRow): IssueSeed {
  return { code: 'ROW_OVERRIDE', role: row.role, subject: row.key, rows: [row.key], blocking: true,
    description: 'Record a hold or exclusion for this physical row.' };
}

/** A mapped catalogue branch that is blank or null is the only unconfirmed value on the row. */
const branchOnlyGap = (row: ReviewRow) => row.role === 'catalogue' && !!row.catalogueBranchMissing
  && row.missing.length === 1 && row.missing[0] === 'branch';

export function unreferencedDeleted(base: ReviewBase): Set<RowKey> {
  const references = new Set(base.rows.filter((row) => row.role === 'loans' && row.item)
    .map((row) => normalizeItemAlias(row.item!)));
  return new Set(base.rows.filter((row) => row.role === 'catalogue' && inScope(base, row) && row.deleted
    && row.item && row.deleted === true && (!row.missing.length || branchOnlyGap(row)) && !row.beyondDeclared && !references.has(normalizeItemAlias(row.item))).map((row) => row.key));
}

export function sourceIssues(base: ReviewBase): IssueSeed[] {
  const scopeRows = base.rows.filter((row) => inScope(base, row));
  const catalogue = scopeRows.filter((row) => row.role === 'catalogue' && row.item);
  const liveItems = new Map<string, ReviewRow[]>();
  const deletedItems = new Map<string, ReviewRow>();
  const loans = new Map<string, ReviewRow[]>();
  const subjectCounts = new Map<string, number>();
  for (const row of scopeRows) {
    const key = JSON.stringify([row.role, row.id]);
    subjectCounts.set(key, (subjectCounts.get(key) ?? 0) + 1);
    if (row.role !== 'loans' || !row.id) continue;
    const group = loans.get(row.id) ?? [];
    group.push(row);
    loans.set(row.id, group);
  }
  for (const row of catalogue) {
    const key = normalizeItemAlias(row.item!);
    if (row.deleted) deletedItems.set(key, row);
    else if (row.deleted === false && !row.beyondDeclared) {
      const group = liveItems.get(key) ?? [];
      group.push(row);
      liveItems.set(key, group);
    }
  }
  const issues: IssueSeed[] = [];
  for (const [subject, group] of loans) {
    if (group.length > 1) issues.push({ code: 'DUPLICATE_LOAN_ID', role: 'loans', subject, blocking: true,
      description: 'Multiple physical rows use this loan ID. Select one record or keep the group held.', rows: group.map((row) => row.key) });
  }
  const { cutoverDate } = base.prepared.scope;
  const policyRows = unreferencedDeleted(base);
  for (const row of scopeRows) {
    const subject = row.id && subjectCounts.get(JSON.stringify([row.role, row.id])) === 1 ? row.id : row.key;
    function add(code: IssueCode, description: string, candidate?: RowKey) {
      issues.push({ code, description, role: row.role, subject, rows: [row.key], blocking: true, candidate });
    }
    // A blank branch on an unreferenced deleted row is carried by its deletion issue, so the exclusion policy can close it.
    const policyCovered = branchOnlyGap(row) && policyRows.has(row.key);
    if (row.deleted) add('DELETED_ROW', 'The archive marks this row deleted. Its disposition needs a decision.'
      + (policyCovered ? ' Its catalogue branch is blank.' : ''));
    if (row.beyondDeclared) add('ROW_BEYOND_DECLARED_COUNT', 'This physical row follows the declared record count.');
    const unknown = row.deleted === null ? [...row.missing, 'deletion flag'] : row.missing;
    if (unknown.length && !policyCovered) add('VALUE_UNKNOWN', 'Unconfirmed source values: ' + unknown.join(', ') + '.');
    if (row.role !== 'loans') continue;
    if ((row.issueDate && row.issueDate > cutoverDate) || (row.returnDate && row.returnDate > cutoverDate)
        || (row.issueDate && row.returnDate && row.returnDate < row.issueDate)) {
      add('DATE_IMPLAUSIBLE', 'An issue or return date falls outside the archive timeline.');
    }
    if (base.policySensitive.has(row.ordinal)) add('POLICY_SENSITIVE', 'Another date convention changes control or cutover membership.');
    if (!row.item) continue;
    const key = normalizeItemAlias(row.item);
    const candidates = liveItems.get(key) ?? [];
    if (candidates.filter((item) => item.item === row.item).length === 1) continue;
    if (candidates.length === 1) add('ITEM_ALIAS', 'A live catalogue record has a unique normalized item code.', candidates[0].key);
    else add('ORPHAN_LOAN', candidates.length > 1 ? 'The item code is ambiguous in the live catalogue.'
      : 'The loan has no live catalogue match.', deletedItems.get(key)?.key);
  }
  return issues;
}



