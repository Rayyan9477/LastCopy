import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { basisDigests } from '../../src/domain/basis.ts';
import { canonicalJson, digest, sha256 } from '../../src/domain/digests.ts';
import { appendEvidence, appendPolicy } from '../../src/domain/review-actions.ts';
import { reconcile } from '../../src/domain/reconcile.ts';
import { createReviewBase } from '../../src/domain/review-base.ts';
import { sourceIssues, unreferencedDeleted } from '../../src/domain/review-rules.ts';
import type { PreparedCase } from '../../src/domain/setup.ts';
import { adaptDbf } from '../../src/formats/adapter.ts';
import type { AdapterResult } from '../../src/formats/types.ts';
import { emptyJournal } from '../../src/domain/review-types.ts';
import type { ReviewBase, ReviewRow, RowKey } from '../../src/domain/review-types.ts';
import { verificationRows } from '../../src/export/verification-sheet.ts';
import type { ControlLine } from '../../src/evidence/control-lines.ts';
import { maxCaseBytes, requireArchiveSizes } from '../../src/formats/input-limits.ts';
import { readJournal } from '../../src/persistence/journal.ts';
import type { ReleaseBasis } from '../../src/persistence/case-basis.ts';
import { reattachOriginals } from '../../src/verify/replay.ts';
import { actor, decide, fixture, out, reviewed, row } from './review-fixture.ts';

async function rescan(base: ReviewBase, edit: (lines: ControlLine[]) => ControlLine[] = (lines) => lines): Promise<ReviewBase> {
  const { control } = base.prepared;
  if (control.kind !== 'report') throw new Error('Expected a control report.');
  const hash = await digest('A replacement PDF');
  const lines = edit(base.lines.map((line) => ({ ...line, reportHash: hash, id: 'rescan:' + line.id,
    method: 'keyed' as const, confirmedBy: 'Second reviewer', region: { x: 0.1, y: 0.1, width: 0.5, height: 0.02 } })));
  const prepared = { ...base.prepared, control: { ...control, hash, confirmed: lines,
    expectedLineIds: lines.map(({ id }) => id) } };
  return { ...base, prepared, lines, basisDigest: (await basisDigests(prepared)).basisDigest };
}

it.each(['a', 'b'] as const)('carries unchanged typed lines from a confirmed rescan in profile %s', async (profile) => {
  const base = await fixture(profile);
  const journal = await reviewed(base);
  const restored = await readJournal(JSON.parse(JSON.stringify(journal)));
  const fresh = await rescan(base, (lines) => lines.reverse());
  const run = await reconcile(fresh, restored);
  expect(run.basisDigest).not.toBe(base.basisDigest);
  expect(run.decisionSetDigest).toBe((await reconcile(base, journal)).decisionSetDigest);
  expect(run.loans).toMatchObject({ accepted: 18, held: 1 });
  expect(run.carried).toBe(journal.decisions.length);
  expect(run.issues.find(({ subject }) => subject === 'L-1020')?.state).toBe('held');
  expect(restored).toEqual(JSON.parse(JSON.stringify(journal)));
});

it.each(['changed field', 'duplicate', 'missing line', 'different scope'] as const)('stales cited evidence on a rescan with %s', async (variant) => {
  const base = await fixture();
  const journal = await reviewed(base);
  const fresh = await rescan(base, (lines) => {
    const index = lines.findIndex((line) => line.kind === 'loan' && line.loanId === 'L-1017');
    const target = lines[index];
    if (target.kind !== 'loan') throw new Error('Expected a loan line.');
    if (variant === 'changed field') lines[index] = { ...target, item: 'T-023' };
    if (variant === 'duplicate') lines.push({ ...target, id: 'copy' });
    if (variant === 'missing line') lines.splice(index, 1);
    return lines;
  });
  if (variant === 'different scope') fresh.prepared.scopeComparison = 'different';
  const run = await reconcile(fresh, journal);
  expect(run.issues.find(({ subject }) => subject === 'L-1017')?.state).toBe('stale');
});

it('stales a cited absence if the new report prints the formerly absent loan', async () => {
  const base = await fixture();
  const old = await reviewed(base);
  const journal = await decide(base, old, 'ORPHAN_LOAN', 'L-1020', [out('loans:20', 'hold')],
    [{ kind: 'report-absence', loanId: 'L-1020' }, row('loans:20')]);
  const again = await reconcile(await rescan(base), journal);
  expect(again.issues.find(({ subject }) => subject === 'L-1020')?.state).toBe('held');
  const fresh = await rescan(base, (lines) => [...lines, {
    ...lines[0], id: 'new-line', kind: 'loan', loanId: 'L-1020', item: 'T-099', issueDate: '2026-04-15',
  }]);
  const run = await reconcile(fresh, journal);
  expect(run.issues.find(({ subject }) => subject === 'L-1020')?.state).toBe('stale');
});

it('keeps an explicit hold from a different issue when applying the deletion policy', async () => {
  const original = await fixture();
  const key = 'catalogue:31' satisfies RowKey;
  const catalogue = original.rowIndex.get(key)!;
  const base = { ...original, rows: original.rows.map((entry) => entry.key === key ? { ...catalogue, beyondDeclared: true } : entry) };
  base.rowIndex = new Map(base.rows.map((entry) => [entry.key, entry]));
  const journal = await decide(base, emptyJournal(), 'ROW_BEYOND_DECLARED_COUNT', catalogue.id!, [out(key, 'hold')], [row(key)]);
  const run = await reconcile(base, journal);
  await expect(appendPolicy(base, journal, run, { actor, rationale: 'Keep recorded decisions.' })).rejects.toThrow(/No unreviewed/u);
  expect(run.rows.find((entry) => entry.key === key)?.disposition).toBe('held');
});

it('rejects an override on a source issue and retires an existing override if an issue appears', async () => {
  const base = await fixture();
  const journal = await reviewed(base);
  await expect(decide(base, journal, 'ROW_OVERRIDE', 'loans:20', [out('loans:20', 'exclude')],
    [row('loans:20')], { override: 'loans:20' })).rejects.toThrow(/existing issues/u);
  const key = 'loans:16' satisfies RowKey;
  const revised = await decide(base, journal, 'ROW_OVERRIDE', key, [out(key, 'exclude')], [row(key)], { override: key });
  expect((await reconcile(base, revised)).rows.find((entry) => entry.key === key)?.disposition).toBe('excluded');
  const next = { ...base, rows: base.rows.map((entry) => entry.key === key ? { ...entry, deleted: true } : entry) };
  next.rowIndex = new Map(next.rows.map((entry) => [entry.key, entry]));
  const run = await reconcile(next, revised);
  expect(run.issues.find((issue) => issue.code === 'ROW_OVERRIDE')?.state).toBe('retired');
  expect(run.rows.find((entry) => entry.key === key)?.disposition).toBe('held');
});

it('lists source-backed tool details, sample reasons and only active hold owners', async () => {
  const base = await fixture();
  const journal = await reviewed(base);
  const changed = await decide(base, journal, 'ORPHAN_LOAN', 'L-1020', [out('loans:20', 'hold')],
    [row('loans:20')], { actor: 'Current borrower contact', nextAction: 'Verify the borrower reference.' });
  const run = await reconcile(base, changed);
  const entries = verificationRows(run);
  expect(entries.find(({ key }) => key === 'loans:20')).toMatchObject({
    id: 'L-1020', item: 'T-099', borrower: 'M-0020', label: 'Tile saw 7in', reasons: 'Held row',
    action: 'Verify the borrower reference.', owners: ['Current borrower contact'],
  });
  expect(entries.filter(({ reasons }) => reasons === 'Deterministic draw')).toHaveLength(2);
  expect(entries.find(({ key }) => key === 'loans:12')?.reasons).toBe('Code-page risk');
});

it('preflights the whole archive before reading the first of its attached originals', async () => {
  const mib = 1024 * 1024;
  const files = ['catalogue', 'catalogue-memo', 'loans', 'loans-memo', 'report'] as const;
  const sizes = [70, 35, 80, 34, 31].map((n) => n * mib);
  expect(sizes.reduce((total, size) => total + size, 0)).toBe(maxCaseBytes);
  expect(() => requireArchiveSizes(sizes.map((size) => ({ size })))).not.toThrow();
  const read = vi.fn();
  const originals = files.map((role) => ({ role, name: role, sha256: '0'.repeat(64) }));
  const selection = Object.fromEntries(files.map((role, index) => [role, Object.defineProperties(new File([], role), {
    size: { value: sizes[index] + Number(role === 'report') },
    arrayBuffer: { value: read },
  })]));
  await expect(reattachOriginals({ originals } as ReleaseBasis, selection)).rejects.toThrow(/case byte limit/u);
  expect(read).not.toHaveBeenCalled();
});

it('preserves report citations when a second reviewer reconfirms the same report and regions', async () => {
  const base = await fixture();
  const journal = await reviewed(base);
  const control = base.prepared.control;
  if (control.kind !== 'report') throw new Error('Expected printed evidence.');
  const lines = base.lines.map((line) => ({ ...line, confirmedBy: 'Second reviewer' }));
  const prepared = { ...base.prepared, control: { ...control, confirmed: lines } };
  const run = await reconcile({ ...base, lines, prepared, basisDigest: (await basisDigests(prepared)).basisDigest }, journal);
  expect(run.carried).toBe(6);
  expect(run.loans).toMatchObject({ accepted: 18, held: 1 });
});

it('keeps a catalogue match live when its branch is blank and permits a documented blank borrower', async () => {
  const original = await fixture();
  const rows = original.rows.map((entry) => entry.key === 'catalogue:1' ? { ...entry, branch: undefined,
    catalogueBranchMissing: true, missing: ['branch'] } : entry.key === 'loans:2' ? { ...entry,
    borrower: undefined, borrowerBlank: true, missing: ['borrower'] } : entry);
  const base = { ...original, rows, rowIndex: new Map(rows.map((entry) => [entry.key, entry])) };
  const initial = await reconcile(base, emptyJournal());
  expect(initial.rows.find(({ key }) => key === 'loans:1')?.disposition).toBe('accepted-open');
  expect(initial.rows.find(({ key }) => key === 'catalogue:1')?.disposition).toBe('held');
  const target = base.rowIndex.get('loans:2')!;
  const journal = await decide(base, emptyJournal(), 'VALUE_UNKNOWN', target.id!, [out(target.key, 'accept-open')], [row(target.key)],
    { rationale: 'Printed line matches. Borrower reference is unrecorded.' });
  expect((await reconcile(base, journal)).rows.find(({ key }) => key === target.key))
    .toMatchObject({ disposition: 'accepted-open', borrower: undefined });
});

it('reports deep canonical input with a bounded message', () => {
  let value: unknown = null;
  for (let depth = 0; depth < 100; depth++) value = [value];
  expect(() => canonicalJson(value)).toThrow(/nested levels/u);
});


// Feature: review-round-3, R9 and R10 helpers. Inputs are the Cedar Street Profile A originals, read-only.
async function archive(codePageMark: number, profile: 'a' | 'b' = 'a'): Promise<[AdapterResult, AdapterResult]> {
  const originals = new URL('../../fixtures/golden/cedar-street/profile-' + profile + '/', import.meta.url);
  const kind = profile === 'a' ? 'dbt' : 'fpt';
  const read = async (role: 'catalogue' | 'loans', name: string) => {
    const bytes = new Uint8Array(readFileSync(new URL(name + '.DBF', originals)));
    const memo = new Uint8Array(readFileSync(new URL(name + '.' + kind.toUpperCase(), originals)));
    const result = await adaptDbf({ bytes, role, sourceSha256: await sha256(bytes),
      memo: { kind, bytes: memo, sourceSha256: await sha256(memo) } });
    return { ...result, header: { ...result.header, codePageMark } };
  };
  return [await read('catalogue', 'TOOLS'), await read('loans', 'LOANS')];
}

async function remapped(base: ReviewBase, inputs: [AdapterResult, AdapterResult],
  change: { codePage?: string; unmappedBranch?: true }) {
  const sources = base.prepared.sources.map((source) => {
    const mapping: typeof source.mapping = { ...source.mapping, codePage: change.codePage ?? source.mapping.codePage };
    if (change.unmappedBranch && mapping.role === 'catalogue') {
      mapping.fields = { itemCode: mapping.fields.itemCode, displayLabel: mapping.fields.displayLabel };
    }
    return { ...source, mapping };
  }) as PreparedCase['sources'];
  return createReviewBase({ ...base.prepared, sources }, inputs);
}

function patched(base: ReviewBase, key: RowKey, patch: Partial<ReviewRow>): ReviewBase {
  const rows = base.rows.map((entry) => entry.key === key ? { ...entry, ...patch } : entry);
  return { ...base, rows, rowIndex: new Map(rows.map((entry) => [entry.key, entry])) };
}

it('R9 treats an unmapped catalogue branch as intentionally absent, never VALUE_UNKNOWN', async () => {
  const base = await fixture();
  const next = await remapped(base, await archive(0), { unmappedBranch: true });
  const catalogue = next.rows.filter(({ role }) => role === 'catalogue');
  expect(catalogue.length).toBeGreaterThan(0);
  for (const entry of catalogue) {
    expect(entry.branch).toBeUndefined();
    expect(entry.missing).not.toContain('branch');
    expect(entry.catalogueBranchMissing).toBeUndefined();
  }
  expect(sourceIssues(next).filter(({ code, role, description }) =>
    code === 'VALUE_UNKNOWN' && role === 'catalogue' && /branch/u.test(description))).toEqual([]);
  const eligible = unreferencedDeleted(next);
  for (const key of unreferencedDeleted(base)) expect(eligible.has(key)).toBe(true);
});

it('R9 keeps a blank mapped catalogue branch visible on a live row', async () => {
  const base = patched(await fixture(), 'catalogue:1', { branch: undefined, catalogueBranchMissing: true, missing: ['branch'] });
  const issues = sourceIssues(base).filter(({ rows }) => rows.includes('catalogue:1'));
  expect(issues.map(({ code }) => code)).toEqual(['VALUE_UNKNOWN']);
  expect(issues[0].description).toContain('branch');
  expect(base.rowIndex.get('catalogue:1')).toMatchObject({ catalogueBranchMissing: true, missing: ['branch'] });
});

it('R9 lets the exclusion policy cover an unreferenced deleted row whose only gap is a blank branch', async () => {
  const original = await fixture();
  const key = [...unreferencedDeleted(original)][0];
  expect(key).toBeDefined();
  const base = patched(original, key, { branch: undefined, catalogueBranchMissing: true, missing: ['branch'] });
  expect(unreferencedDeleted(base).has(key)).toBe(true);
  const codes = sourceIssues(base).filter(({ rows }) => rows.includes(key)).map(({ code }) => code);
  expect(codes).toEqual(['DELETED_ROW']);

  const run = await reconcile(base, emptyJournal());
  const journal = await appendPolicy(base, emptyJournal(), run, { actor, rationale: 'Exclude unreferenced deleted items.' });
  const after = await reconcile(base, journal);
  expect(after.rows.find((entry) => entry.key === key)?.disposition).toBe('excluded');
  expect(after.issues.filter((issue) => issue.rows.includes(key) && ['open', 'held', 'stale'].includes(issue.state))).toEqual([]);
  expect(base.rowIndex.get(key)).toMatchObject({ catalogueBranchMissing: true, missing: ['branch'] });
});

it.each([
  ['an unknown or malformed mapped branch', { catalogueBranchMissing: undefined, missing: ['branch'] }],
  ['a branch gap beside another unknown value', { catalogueBranchMissing: true, missing: ['item', 'branch'] }],
  ['another unknown value alone', { catalogueBranchMissing: undefined, missing: ['item'] }],
] as const)('R9 keeps a deleted unreferenced row held with %s', async (_name, patch) => {
  const original = await fixture();
  const key = [...unreferencedDeleted(original)][0];
  const base = patched(original, key, { branch: undefined, ...patch, missing: [...patch.missing] });
  expect(unreferencedDeleted(base).has(key)).toBe(false);
  expect(sourceIssues(base).filter(({ rows }) => rows.includes(key)).map(({ code }) => code)).toContain('VALUE_UNKNOWN');
});

const highBit = (inputs: [AdapterResult, AdapterResult], entry: ReviewRow) =>
  inputs[entry.role === 'catalogue' ? 0 : 1].rows[entry.ordinal - 1].fields
    .some((field) => field.type === 'C' && field.rawBytes.some((byte) => byte >= 128));

it.each([
  ['the declared page is the confirmed decoder', 0x02, 'cp850', false],
  ['the declared page differs from the confirmed decoder', 0x03, 'cp850', true],
  ['the mark is absent', 0x00, 'cp850', true],
  ['the mark is unsupported', 0xff, 'cp850', true],
  ['the file is left undecoded', 0x00, 'leave-undecoded', false],
  ['the file is left undecoded despite a declared page', 0x02, 'leave-undecoded', false],
] as const)('R10 flags high-bit text only when %s', async (_name, mark, decoder, risky) => {
  const inputs = await archive(mark);
  const base = await remapped(await fixture(), inputs, { codePage: decoder });
  const withHighBit = base.rows.filter((entry) => highBit(inputs, entry));
  expect(withHighBit.length).toBeGreaterThan(0);
  for (const entry of base.rows) expect(entry.highBitUndeclared, entry.key).toBe(risky && highBit(inputs, entry));
});

it.each(['a', 'b'] as const)('Q12 discloses unmapped catalogue scope in profile %s', async (profile) => {
  const base = await fixture(profile);
  const inputs = await archive(0, profile);
  const unmapped = await remapped(base, inputs, { unmappedBranch: true });
  const expected = 'No catalogue branch column was mapped; every catalogue row is treated as in scope.';
  const mapped = await reconcile(base, await reviewed(base));
  const allBranches = await reconcile(unmapped, await reviewed(unmapped));
  expect(mapped.limits).not.toContain(expected);
  expect(allBranches.limits.filter((limit) => limit === expected)).toHaveLength(1);
  expect(allBranches.loans).toEqual(mapped.loans);
  expect(allBranches.rows.find(({ key }) => key === 'loans:20')?.disposition).toBe('held');
});

it.each(['a', 'b'] as const)('Q13 samples memo-only high-bit bytes when overriding the declared decoder in profile %s', async (profile) => {
  const base = await fixture(profile);
  const inputs = await archive(0x02, profile);
  const loan = inputs[1].rows[6];
  expect(loan.fields.some((field) => field.type === 'C' && field.rawBytes.some((byte) => byte >= 128))).toBe(false);
  const field = loan.fields.find((entry) => entry.memo)!;
  field.memo = { ...field.memo!, bytes: new Uint8Array([0x42, 0xe9]) };
  for (const [codePage, risky] of [['windows-1252', true], ['cp850', false], ['leave-undecoded', false]] as const) {
    const configured = await remapped(base, inputs, { codePage });
    expect(configured.rowIndex.get('loans:7')?.highBitUndeclared).toBe(risky);
    const run = await reconcile(configured, await reviewed(configured));
    expect(run.sampleReasons.get('loans:7')?.includes('Code-page risk') ?? false).toBe(risky);
  }
});

it.each(['a', 'b'] as const)('Q14 validates the same observation and policy fields on write and read in profile %s', async (profile) => {
  const base = await fixture(profile);
  const start = emptyJournal();
  const expected = await reconcile(base, start);
  const valid = { kind: 'borrower-confirmation', result: 'confirmed-out', actor: ' Recorder ', note: ' Tool still out ',
    subject: 'L-1001', confirmedItem: 'T-001', checkedOn: '2026-04-18', confirmedIssueDate: '2026-03-28' } as const;
  for (const edit of [{ actor: 'R'.repeat(101) }, { note: ' ' }, { confirmedIssueDate: '2026-04-19' }, { confirmedItem: '' }]) {
    const draft = { ...valid, ...edit };
    await expect(appendEvidence(base, start, expected, draft)).rejects.toThrow();
    const record = { ...draft, independence: 'system-independent' };
    await expect(readJournal({ ...start, evidence: [{ ...record, id: await digest(record) }] })).rejects.toThrow();
  }
  const journal = await appendEvidence(base, start, expected, valid);
  expect(journal.evidence[0]).toMatchObject({ actor: 'Recorder', note: 'Tool still out' });
  const changed = await reconcile(base, journal);
  await expect(appendPolicy(base, journal, changed, { actor: ' ', rationale: 'Exclude deleted rows.' })).rejects.toThrow(/Reviewer/u);
  const withPolicy = await appendPolicy(base, journal, changed, { actor, rationale: 'Exclude deleted rows.' });
  expect(await readJournal(withPolicy)).toEqual(withPolicy);
  const [policy] = withPolicy.policies;
  await expect(readJournal({ ...withPolicy, policies: [{ ...policy, actor: ' ' }] })).rejects.toThrow(/Reviewer/u);
});
