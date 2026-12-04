import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

import { adaptDbf } from '../../src/formats/adapter.ts';
import { canReuseMapping, locateMappedField, mappingProblems, normalizeLoans } from '../../src/domain/mapping.ts';
import type { TableMapping } from '../../src/domain/mapping.ts';
import { compareDatePolicies } from '../../src/domain/policy-evidence.ts';

const root = new URL('../../fixtures/', import.meta.url);
const load = (name: string) => readFileSync(new URL(name, root));
function adapt(name: string, role: 'loans' | 'catalogue' = 'loans') {
  const bytes = load(name);
  return adaptDbf({ bytes, role, sourceSha256: createHash('sha256').update(bytes).digest('hex') });
}
const loans: Extract<TableMapping, { role: 'loans' }> = {
  role: 'loans', schemaFingerprint: 'loan-schema', codePage: 'cp850',
  fields: { loanId: 'LOANNO', itemCode: 'TOOLNO', borrowerRef: 'MEMBER', branch: 'BRANCH', issueDate: 'DATEOUT', returnDate: 'DATEIN' },
  noRecordedReturn: { blank: true, null: false, zeroDate: false },
};

it('reuses mappings only against the same schema fingerprint and source role', () => {
  const source = adapt('golden/cedar-street/profile-a/LOANS.DBF');
  expect(canReuseMapping(loans, 'loan-schema', 'loans')).toBe(true);
  expect(canReuseMapping(loans, 'other-schema', 'loans')).toBe(false);
  expect(canReuseMapping(loans, 'loan-schema', 'catalogue')).toBe(false);
  expect(mappingProblems(loans, source, 'loan-schema')).toEqual([]);
  expect(() => normalizeLoans(source, loans, 'other-schema')).toThrow(/schema/u);
});

it('applies profile-specific return conventions and preserves raw null precedence', () => {
  const first = adapt('golden/cedar-street/profile-a/LOANS.DBF');
  const visual = adapt('negative/N7/profile-b/LOANS.DBF');
  const a = normalizeLoans(first, loans, 'loan-schema');
  expect(a[0].returnDate).toMatchObject({ sourceState: 'blank', state: 'blank', returnState: 'none-recorded' });
  const b = normalizeLoans(visual, {
    ...loans, codePage: 'windows-1252', noRecordedReturn: { blank: false, null: true, zeroDate: false },
  }, 'loan-schema');
  expect(b[21].returnDate).toMatchObject({ sourceState: 'blank', returnState: 'unknown' });
  expect(b[22].returnDate).toMatchObject({ sourceState: 'malformed', returnState: 'unknown' });
  expect(b[23].returnDate).toMatchObject({ sourceState: 'null', state: 'null', returnState: 'none-recorded' });
  expect(b[23].returnDate.value).toBeUndefined();
  expect(b[23].returnDate.locator).toMatchObject({ sourceSha256: visual.sourceSha256, recordOrdinal: 24, field: 'DATEIN' });
});

it('requires an explicit zero-date convention and preserves malformed raw-date evidence', () => {
  const archive = adapt('negative/N7/profile-a/LOANS.DBF');
  const baseline = normalizeLoans(archive, loans, 'loan-schema');
  expect(baseline[22].returnDate).toMatchObject({ state: 'malformed', returnState: 'unknown' });
  const mapped = normalizeLoans(archive, {
    ...loans, noRecordedReturn: { ...loans.noRecordedReturn, zeroDate: true },
  }, 'loan-schema');
  expect(mapped[22].returnDate).toMatchObject({ state: 'malformed', returnState: 'none-recorded' });
  expect(mapped[21].returnDate).toMatchObject({ state: 'malformed', returnState: 'unknown' });
});

it('keeps the high-bit display value undecoded until its operator mapping is chosen', () => {
  const archive = adapt('golden/cedar-street/profile-a/TOOLS.DBF', 'catalogue');
  const item = archive.rows[13];
  const cp437 = locateMappedField(archive, item, 'DESCR', 'cp437');
  const cp850 = locateMappedField(archive, item, 'DESCR', 'cp850');
  expect(cp437.value).toBe("S¢ren's bench vise");
  expect(cp850.value).toBe("Søren's bench vise");
  expect(locateMappedField(archive, item, 'DESCR', 'leave-undecoded').state).toBe('undecoded');
  expect(cp437.locator).toEqual(cp850.locator);
});

it('detects the V2-O2 membership swap although both policies parse every field', () => {
  const result = adapt('variants/V2-O2/profile-a/LOANS.DBF');
  expect(mappingProblems(loans, result, 'loan-schema')).toHaveLength(2);
  const evidence = compareDatePolicies({
    result, mapping: loans, schemaFingerprint: 'loan-schema',
    policies: [{ format: 'DD/MM/YY', centuryPivot: 50 }, { format: 'MM/DD/YY', centuryPivot: 50 }],
    controlDate: '2026-04-18', cutoverDate: '2026-05-31',
  });
  expect(evidence.invalidDates).toEqual([0, 0]);
  expect(evidence.differingRows).toEqual([
    { ordinal: 16, loanId: 'L-1016', controlChanged: true, cutoverChanged: false },
    { ordinal: 22, loanId: 'L-1022', controlChanged: true, cutoverChanged: false },
  ]);
});

it('normalizes an all-NUL date only after the operator confirms zero dates are empty', () => {
  const bytes = Uint8Array.from(load('golden/cedar-street/profile-a/LOANS.DBF'));
  const initial = adaptDbf({ bytes, role: 'loans', sourceSha256: 'a'.repeat(64) });
  const { byteRange } = initial.rows[0].fields.find(({ field }) => field === 'DATEIN')!;
  bytes.fill(0, byteRange.start, byteRange.start + byteRange.length);
  const source = adaptDbf({ bytes, role: 'loans', sourceSha256: 'b'.repeat(64) });
  expect(normalizeLoans(source, loans, 'loan-schema')[0].returnDate.returnState).toBe('unknown');
  expect(normalizeLoans(source, { ...loans, noRecordedReturn: { ...loans.noRecordedReturn, zeroDate: true } }, 'loan-schema')[0].returnDate)
    .toMatchObject({ state: 'malformed', returnState: 'none-recorded' });
});

it('allows a catalogue mapping without a branch column and keeps loan scope required', () => {
  const source = adapt('golden/cedar-street/profile-a/TOOLS.DBF', 'catalogue');
  expect(mappingProblems({ role: 'catalogue', schemaFingerprint: 'cat', codePage: 'cp850', fields: { itemCode: 'TOOLNO' } }, source, 'cat'))
    .toEqual([]);
  expect(mappingProblems({ ...loans, fields: { ...loans.fields, branch: '' } },
    adapt('golden/cedar-street/profile-a/LOANS.DBF'), 'loan-schema')).toContain('branch must reference a compatible source field.');
});
