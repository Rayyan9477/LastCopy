import { expect, it } from 'vitest';
import fc from 'fast-check';
import { appendDecision, appendEvidence } from '../../src/domain/review-actions.ts';
import { compareControl } from '../../src/domain/control-comparison.ts';
import { reconcile } from '../../src/domain/reconcile.ts';
import { digest } from '../../src/domain/digests.ts';
import { emptyJournal } from '../../src/domain/review-types.ts';
import type { Citation, Journal, ReviewBase } from '../../src/domain/review-types.ts';
import { actor, decide, fixture, line, out, reviewed, row } from './review-fixture.ts';

it.each(['a', 'b'] as const)('matches approved Cedar Street counts and sample in profile %s', async (profile) => {
  const base = await fixture(profile);
  const before = await reconcile(base, emptyJournal());
  expect(before.loans).toEqual({ accepted: 16, historical: 3, excluded: 0, held: 5 });
  expect(before.catalogue).toEqual({ accepted: 30, excluded: 0, held: 2 });
  expect(before.control).toMatchObject({ level: 'row-keyed', state: 'discrepant', reportCount: 18, count: 16, possible: [16, 20] });
  expect(before.control.pending).toHaveLength(2);
  const journal = await reviewed(base);
  const after = await reconcile(base, journal);
  expect(after.loans).toEqual({ accepted: 18, historical: 3, excluded: 2, held: 1 });
  expect(after.catalogue).toEqual({ accepted: 30, excluded: 1, held: 1 });
  expect(after.control).toMatchObject({ level: 'row-keyed', state: 'matched', reportCount: 18, count: 18, possible: [18, 19], explained: 0 });
  expect(after.label).toBe('Reviewed with holds');
  expect(after.issues.filter(({ state }) => state === 'open')).toEqual([]);
  expect(after.rows.find(({ key }) => key === 'loans:20')?.disposition).toBe('held');
  expect(after.sample).toEqual(expect.arrayContaining(profile === 'a' ? ['loans:20', 'catalogue:32', 'loans:12'] : ['loans:20', 'catalogue:32']));
  expect(after.sample).toHaveLength(profile === 'a' ? 5 : 4);
  expect((await reconcile(base, journal)).sample).toEqual(after.sample);
});

it.each([['V2-O1', 'wrongDuplicate', 'L-1018'], ['V2-O3', 'wrongAlias', 'L-1017']] as const)('%s finds wrong membership attributes at 18 = 18', async (_, flag, subject) => {
  const base = await fixture();
  const run = await reconcile(base, await reviewed(base, { [flag]: true }));
  expect(run.control).toMatchObject({ state: 'discrepant', count: 18, reportCount: 18 });
  expect(run.control.differences).toEqual([expect.objectContaining({ code: 'ATTRIBUTE_MISMATCH', subject })]);
});

it('V2-O4 catches an omitted printed loan and an extra deleted loan at an equal count', async () => {
  const base = await fixture();
  const journal = await reviewed(base, { wrongDelete: true });
  const next = await decide(base, journal, 'ROW_OVERRIDE', 'loans:16', [out('loans:16', 'exclude')], [row('loans:16')], { override: 'loans:16' });
  const review = await reconcile(base, next);
  expect(review.control.count).toBe(18);
  expect(review.control.differences.map(({ code, subject }) => [code, subject])).toEqual([
    ['REPORT_LINE_UNMATCHED', 'L-1016'], ['NOT_ON_REPORT', 'L-1021'],
  ]);
});

it.each([false, true])('V2-O2 checks both date conventions independently (month first %s)', async (monthFirst) => {
  const base = await fixture('a', 'V2-O2', { monthFirst });
  expect([...base.policySensitive]).toEqual([16, 22]);
  let journal = await reviewed(base);
  journal = await decide(base, journal, 'POLICY_SENSITIVE', 'L-1016', [out('loans:16', 'accept-open')],
    [monthFirst ? row('loans:16') : line(base, 'L-1016')]);
  journal = await decide(base, journal, 'POLICY_SENSITIVE', 'L-1022', [out('loans:22', 'accept-historical')],
    [monthFirst ? row('loans:22') : { kind: 'report-absence', loanId: 'L-1022' }]);
  const run = await reconcile(base, journal);
  expect(run.control.count).toBe(18);
  expect(run.control.differences.map(({ code, subject }) => [code, subject])).toEqual(monthFirst
    ? [['REPORT_LINE_UNMATCHED', 'L-1016'], ['NOT_ON_REPORT', 'L-1022']] : []);
  expect(run.rollForward.issued).toEqual(monthFirst ? ['loans:16'] : []);
  expect(run.rollForward.returned).toEqual(monthFirst ? ['loans:22'] : []);
});

it('V3 carries three decisions, then accounts for the later issue and later return', async () => {
  const base = await fixture();
  const nextBase = await fixture('a', 'V3');
  const journal = await reviewed(base);
  const carried = await reconcile(nextBase, journal);
  expect(carried.carried).toBe(3);
  expect(carried.issues.filter(({ state }) => state === 'stale').map(({ subject }) => subject).sort()).toEqual(['L-1018', 'L-1020', 'L-1021']);
  const review = await reconcile(nextBase, await reviewed(nextBase, {}, journal));
  expect(review.control).toMatchObject({ state: 'matched', count: 18 });
  expect(review.loans).toEqual({ accepted: 18, historical: 4, excluded: 2, held: 1 });
  expect(review.rollForward).toEqual({ opening: 18, closing: 18, issued: ['loans:25'], returned: ['loans:3'], closedByEvidence: [] });
  expect(review.rows.find(({ key }) => key === 'loans:25')?.corroboration).toBe('none');
});

it('V5 changes one physical row and only stales the duplicate decision', async () => {
  const base = await fixture();
  const journal = await reviewed(base);
  const nextBase = await fixture('a', 'V5');
  const carried = await reconcile(nextBase, journal);
  expect(carried.carried).toBe(5);
  expect(carried.issues.filter(({ state }) => state === 'stale').map(({ subject }) => subject)).toEqual(['L-1018']);
  const next = await decide(nextBase, journal, 'DUPLICATE_LOAN_ID', 'L-1018',
    [out('loans:18', 'accept-open'), out('loans:19', 'exclude')], [line(nextBase, 'L-1018')]);
  expect((await reconcile(nextBase, next)).control.differences).toEqual([expect.objectContaining({ code: 'ATTRIBUTE_MISMATCH', subject: 'L-1018' })]);
  const display = await fixture('a', undefined, { displayMapping: true });
  expect(display.basisDigest).not.toBe(base.basisDigest);
  expect((await reconcile(display, journal)).carried).toBe(6);
  const draft = { actor, rationale: 'Test old basis.', issueKey: '', citations: [row('loans:20')], outcomes: [] };
  await expect(appendDecision(nextBase, journal, await reconcile(base, journal), draft)).rejects.toThrow(/basis/u);
  await expect(appendDecision(nextBase, next, carried, draft)).rejects.toThrow(/history/u);
});

it('V4 and a missing report stay source-only', async () => {
  const different = await fixture('a', 'V4');
  const review = await reconcile(different, await reviewed(different));
  expect(review.label).toBe('Source-only');
  expect(review.control).toMatchObject({ state: 'incomparable', level: 'source-only', count: 18, reportCount: 18,
    differences: [expect.objectContaining({ code: 'SCOPE_INCOMPARABLE' })] });
  const sourceOnly = await fixture('a', undefined, { noReport: true });
  expect((await reconcile(sourceOnly, emptyJournal())).control.state).toBe('not-provided');
});

async function independentFollowUp(base: ReviewBase, journal: Journal, found: boolean) {
  journal = await appendEvidence(base, journal, await reconcile(base, journal), { kind: 'shelf-check', result: found ? 'present' : 'absent',
    subject: 'T-099', checkedOn: '2026-04-20', actor, note: 'Fixture shelf check.' });
  if (!found) journal = await appendEvidence(base, journal, await reconcile(base, journal), {
    kind: 'borrower-confirmation', result: 'confirmed-out', subject: 'L-1020', checkedOn: '2026-04-20', actor, note: 'Fixture borrower confirmed still out.',
  });
  const citations: Citation[] = journal.evidence.map(({ id }) => ({ kind: 'evidence', id }));
  journal = await decide(base, journal, 'ORPHAN_LOAN', 'L-1020',
    [{ key: 'loans:20', outcome: found ? 'accept-historical' : 'accept-open', closedByEvidence: found ? true : undefined }], citations);
  journal = await decide(base, journal, 'DELETED_ROW', 'T-099', [out('catalogue:32', 'accept-open')], citations);
  if (!found) journal = await decide(base, journal, 'NOT_ON_REPORT', 'L-1020', [], citations);
  return reconcile(base, journal);
}

it.each([true, false])('V6 closes the hold with independent evidence (shelf present %s)', async (found) => {
  const base = await fixture();
  const review = await independentFollowUp(base, await reviewed(base), found);
  expect(review.label).toBe('Reviewed and reconciled');
  expect(review.loans).toEqual({ accepted: found ? 18 : 19, historical: found ? 4 : 3, excluded: 2, held: 0 });
  expect(review.catalogue).toEqual({ accepted: 31, excluded: 1, held: 0 });
  expect(review.control).toMatchObject({ state: found ? 'matched' : 'explained', reportCount: 18, explained: found ? 0 : 1 });
  const orphan = review.rows.find(({ key }) => key === 'loans:20')!;
  expect(orphan.returnDate).toBeUndefined();
  expect(orphan.effectiveReturnState).toBe(found ? 'closed-by-evidence' : 'none-recorded');
  if (!found) expect(orphan.corroboration).toBe('independent');
});

it('V1 retains aggregate confidence, and memo citations need confirmed pairing', async () => {
  const noPair = await fixture('a', 'V1');
  expect((await reconcile(noPair, emptyJournal())).control.differences).toEqual([expect.objectContaining({ code: 'AGGREGATE_MISMATCH' })]);
  await expect(reviewed(noPair, { aggregate: true })).rejects.toThrow(/Confirm the cited memo pairing first/u);
  const paired = await fixture('a', 'V1', { confirmPairing: true });
  const journal = await reviewed(paired, { aggregate: true });
  expect((await reconcile(paired, journal)).control).toMatchObject({ count: 18, state: 'matched', level: 'aggregate' });
  expect((await independentFollowUp(paired, journal, true)).label).toBe('Reviewed, aggregate only');
});

it('N4b holds the decision on a structurally valid, unconfirmed replacement memo', async () => {
  const substituted = await fixture('a', 'N4b', { aggregate: true });
  await expect(reviewed(substituted, { aggregate: true })).rejects.toThrow(/Confirm the cited memo pairing first/u);
  const confirmed = await fixture('a', 'N4b', { aggregate: true, confirmPairing: true });
  const review = await reconcile(confirmed, await reviewed(confirmed, { aggregate: true }));
  expect(review.limits).toContain('Memo pairing confirmed by the operator.');
});

it('N5 preserves a deleted loan as a hold, and N2b holds the complete undeclared row', async () => {
  const deletion = await fixture('a', 'N5');
  const review = await reconcile(deletion, emptyJournal());
  expect(review.rows.filter(({ deleted }) => deleted).every(({ disposition }) => disposition === 'held')).toBe(true);
  expect(review.rows.find(({ key }) => key === 'loans:21')?.disposition).toBe('held');
  const undeclared = await fixture('a', 'N2b');
  const overflow = await reconcile(undeclared, emptyJournal());
  expect(overflow.issues).toContainEqual(expect.objectContaining({ code: 'ROW_BEYOND_DECLARED_COUNT', rows: ['loans:24'] }));
  expect(overflow.rows.find(({ key }) => key === 'loans:24')?.disposition).toBe('held');
});

it('stales a decision exactly when one of its declared row or date inputs changes', async () => {
  const base = await fixture();
  const journal = await reviewed(base);
  await fc.assert(fc.asyncProperty(fc.integer({ min: 1, max: 24 }), fc.boolean(), async (ordinal, moveDate) => {
    const updated = { ...base, rows: await Promise.all(base.rows.map(async (row) => row.role === 'loans' && row.ordinal === ordinal
      ? { ...row, rawSha256: await digest({ mutation: ordinal }) } : row)),
      prepared: { ...base.prepared, scope: { ...base.prepared.scope, cutoverDate: moveDate ? '2026-04-19' : base.prepared.scope.cutoverDate } },
      basisDigest: await digest({ ordinal, moveDate }),
    };
    updated.rowIndex = new Map(updated.rows.map((row) => [row.key, row]));
    const duplicate = (await reconcile(updated, journal)).issues.find(({ code }) => code === 'DUPLICATE_LOAN_ID');
    expect(duplicate?.state === 'stale').toBe(ordinal === 18 || ordinal === 19 || moveDate);
  }), { seed: 270411, numRuns: 48 });
});


it('requires the independent borrower to confirm the attributes of an accepted mismatched row', async () => {
  const base = await fixture();
  let journal = await reviewed(base, { wrongAlias: true });
  journal = await appendEvidence(base, journal, await reconcile(base, journal), { actor, kind: 'shelf-check',
    subject: 'T7', result: 'present', checkedOn: '2026-04-20', note: 'Saw a tool on the shelf.' });
  const cite = (): Citation[] => [{ kind: 'evidence', id: journal.evidence.at(-1)!.id }];
  await expect(decide(base, journal, 'ATTRIBUTE_MISMATCH', 'L-1017', [], cite())).rejects.toThrow(/independent evidence/u);
  const row = base.rowIndex.get('loans:17')!;
  journal = await appendEvidence(base, journal, await reconcile(base, journal), { actor, kind: 'borrower-confirmation',
    subject: 'L-1017', result: 'confirmed-out', checkedOn: '2026-04-20', note: 'Borrower verified the accepted item and issue date.',
    confirmedItem: 'T-023', confirmedIssueDate: row.issueDate });
  journal = await decide(base, journal, 'ATTRIBUTE_MISMATCH', 'L-1017', [], cite());
  const run = await reconcile(base, journal);
  expect(run.control).toMatchObject({ state: 'explained', explained: 1 });
  expect(run.rows.find(({ key }) => key === row.key)?.corroboration).toBe('independent');
});

it('keeps a printed control membership documented when the loan is later closed by evidence', async () => {
  const original = await fixture();
  const orphan = original.rowIndex.get('loans:20')!;
  const existing = original.lines.find((line) => line.kind === 'loan')!;
  const lines = original.lines.map((line) => line.kind === 'total' ? { ...line, total: 19 } : line);
  lines.push({ ...existing, id: 'printed-orphan', loanId: orphan.id!, item: orphan.item!, issueDate: orphan.issueDate! });
  const control = original.prepared.control;
  if (control.kind !== 'report') throw new Error('Expected fixture report.');
  const prepared = { ...original.prepared, scope: { ...original.prepared.scope, cutoverDate: '2026-04-21' },
    control: { ...control, confirmed: lines, expectedLineIds: lines.map(({ id }) => id) } };
  const base = { ...original, prepared, lines, basisDigest: await digest(prepared) };
  let journal = await reviewed(base);
  journal = await appendEvidence(base, journal, await reconcile(base, journal), { actor, kind: 'shelf-check',
    subject: 'T-099', result: 'present', checkedOn: '2026-04-20', note: 'Tool present at a later shelf check.' });
  journal = await decide(base, journal, 'ORPHAN_LOAN', 'L-1020',
    [{ key: 'loans:20', outcome: 'accept-historical', closedByEvidence: true }], [{ kind: 'evidence', id: journal.evidence.at(-1)!.id }]);
  const run = await reconcile(base, journal);
  expect(run.control).toMatchObject({ state: 'matched', count: 19, reportCount: 19 });
  expect(run.rollForward).toMatchObject({ opening: 19, closing: 18, returned: [], closedByEvidence: ['loans:20'] });
  expect(run.rows.find(({ key }) => key === 'loans:20')?.returnDate).toBeUndefined();
});

// Release hardening R2/C2. These call compareControl directly on ordinary synthetic arrays.
const isoDay = (day: number) => '2026-04-' + String(day).padStart(2, '0');
const flagged = (result: ReturnType<typeof compareControl>, ordinal: number) => result.differences.some(({ code, ordinals }) =>
  (code === 'NOT_ON_REPORT' || code === 'ATTRIBUTE_MISMATCH') && ordinals.includes(ordinal));

it('R2/C2 accounts for each of two physical rows that share a loan ID when the report prints one line', () => {
  const rows = [{ id: 'L-7', item: 'T-1', date: isoDay(3), ordinal: 4 }, { id: 'L-7', item: 'T-1', date: isoDay(3), ordinal: 9 }];
  const lines = [{ id: 'line-1', loanId: 'L-7', item: 'T-1', issueDate: isoDay(3) }];
  const result = compareControl({ provided: true, comparable: true, loans: rows, held: [], lines });
  expect(result.matchedOrdinals).toHaveLength(1);
  const other = [4, 9].find((ordinal) => !result.matchedOrdinals.includes(ordinal))!;
  expect(result.differences).toEqual([{ code: 'NOT_ON_REPORT', subject: 'L-7', ordinals: [other], lineIds: [] }]);
  expect(result.state).toBe('discrepant');
});

it('R2/C2 leaves no physical row unmatched and unflagged when two rows share an ID and one is exact', () => {
  const ordinary = fc.record({
    others: fc.integer({ min: 0, max: 5 }), gap: fc.integer({ min: 0, max: 5 }), exactFirst: fc.boolean(), sameAttributes: fc.boolean(),
    item: fc.integer({ min: 1, max: 99 }), day: fc.integer({ min: 1, max: 28 }),
    otherItem: fc.integer({ min: 1, max: 99 }), otherDay: fc.integer({ min: 1, max: 28 }),
  });
  fc.assert(fc.property(ordinary, (spec) => {
    const exact = { id: 'L-DUP', item: 'T-' + spec.item, date: isoDay(spec.day) };
    const second = spec.sameAttributes ? exact : { id: 'L-DUP', item: 'T-X' + spec.otherItem, date: isoDay(spec.otherDay) };
    const rows: { id: string; item: string; date: string }[] = Array.from({ length: spec.others }, (_, i) =>
      ({ id: 'L-' + (i + 1), item: 'T-' + (100 + i), date: isoDay(1 + i) }));
    const at = Math.min(spec.gap, rows.length);
    rows.splice(at, 0, ...(spec.exactFirst ? [exact, second] : [second, exact]));
    const loans = rows.map((row, i) => ({ ...row, ordinal: i + 1 }));
    const exactOrdinal = loans[at + (spec.exactFirst ? 0 : 1)].ordinal;
    const otherOrdinal = loans[at + (spec.exactFirst ? 1 : 0)].ordinal;
    const lines = loans.filter(({ id }) => id !== 'L-DUP').map(({ id, item, date }) => ({ id: 'line-' + id, loanId: id, item, issueDate: date }));
    lines.push({ id: 'line-dup', loanId: 'L-DUP', item: exact.item, issueDate: exact.date });
    const result = compareControl({ provided: true, comparable: true, loans, held: [], lines });

    for (const { ordinal } of loans) expect(result.matchedOrdinals.includes(ordinal) || flagged(result, ordinal)).toBe(true);
    for (const ordinal of result.matchedOrdinals) expect(flagged(result, ordinal)).toBe(false);
    expect(new Set(result.matchedOrdinals).size).toBe(result.matchedOrdinals.length);
    expect(result.matchedOrdinals.length).toBeLessThanOrEqual(lines.length);
    expect([exactOrdinal, otherOrdinal].filter((ordinal) => result.matchedOrdinals.includes(ordinal))).toHaveLength(1);
    if (!spec.sameAttributes) expect(result.matchedOrdinals).toContain(exactOrdinal);
    const unmatched = result.matchedOrdinals.includes(exactOrdinal) ? otherOrdinal : exactOrdinal;
    expect(flagged(result, unmatched)).toBe(true);
    expect(result.differences.some(({ code }) => code === 'REPORT_LINE_UNMATCHED')).toBe(false);
    expect(result.state).toBe('discrepant');
  }), { numRuns: 100, seed: 271110 });
});

it('R2/C2 keeps printed duplicate lines for one physical row as REPORT_LINE_UNMATCHED', () => {
  fc.assert(fc.property(fc.integer({ min: 1, max: 3 }), (extra) => {
    const ids = Array.from({ length: extra + 1 }, (_, i) => 'p' + i);
    const lines = ids.map((id) => ({ id, loanId: 'L-5', item: 'T-5', issueDate: isoDay(5) }));
    const result = compareControl({ provided: true, comparable: true, held: [], lines,
      loans: [{ id: 'L-5', item: 'T-5', date: isoDay(5), ordinal: 3 }] });
    expect(result.matchedOrdinals).toEqual([3]);
    expect(result.differences).toEqual([{ code: 'REPORT_LINE_UNMATCHED', subject: 'L-5', ordinals: [], lineIds: ids.slice(1) }]);
    expect(result.state).toBe('discrepant');
  }), { seed: 271111 });
});

