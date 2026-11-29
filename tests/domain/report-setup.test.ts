import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { readReport, reportPdfOptions, reportPdfVersion } from '../../src/evidence/report.ts';
import { confirmControlLine, keyedProposal, validRegion } from '../../src/evidence/control-lines.ts';
import type { ControlLine } from '../../src/evidence/control-lines.ts';
import { parseControlProposals } from '../../src/evidence/proposals.ts';
import { comparisonReadiness, prepareComparison } from '../../src/domain/setup.ts';
import type { ComparisonControl } from '../../src/domain/setup.ts';
import { sampleValues } from '../../src/ui/setup/preview.ts';
import { adaptDbf } from '../../src/formats/adapter.ts';
import type { TableMapping } from '../../src/domain/mapping.ts';
import { normalizeItemAlias } from '../../src/domain/normalize.ts';

const root = new URL('../../fixtures/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, root));
const filename = 'cedar-street-loans-2026-04-18.pdf';
const reportFile = (dir: string) => new File([new Uint8Array(read(`${dir}/${filename}`))], filename);
const caseScope = { branch: 'MAIN', controlDate: '2026-04-18', cutoverDate: '2026-04-18' };
const area = { x: 0.1, y: 0.2, width: 0.7, height: 0.05 };

it('extracts the 18 exact Cedar Street loans and the total from the real PDF', async () => {
  const report = await readReport(reportFile('golden/cedar-street/report'));
  try {
    expect(report.kind).toBe('pdf');
    expect(report.scope).toEqual({ branch: 'MAIN', controlDate: '2026-04-18' });
    const golden = read('golden/cedar-street/ledger/report-lines.csv').toString('utf8').trim().split(/\r?\n/u).slice(1)
      .map((line) => { const [, loanId, item, , , issueDate] = line.split(','); return [loanId, item, issueDate]; });
    const proposed = report.proposals.filter((line) => line.kind === 'loan');
    expect(proposed.map(({ loanId, item, issueDate }) => [loanId, item, issueDate])).toEqual(golden);
    expect(report.proposals.filter((line) => line.kind === 'total')).toEqual([expect.objectContaining({ total: 18 })]);
    expect(report.proposals.every((line) => line.method === 'text-layer' && line.page === 1
      && validRegion(line.region) && line.reportHash === report.sourceSha256 && !('independence' in line))).toBe(true);
    expect(new Set(report.proposals.map((line) => line.id)).size).toBe(19);
  } finally { await report.destroy(); }
});

it('proposes rows from the same printed template with relabelled tool and member IDs', () => {
  const text = 'L-2007 Q-007 Cordless drill 18V N-0007 02/04/2026';
  const { proposals } = parseControlProposals([{ text, page: 1, region: area }], 'mirror-report');
  expect(proposals).toEqual([
    expect.objectContaining({ kind: 'loan', loanId: 'L-2007', item: 'Q-007', issueDate: '2026-04-02',
      method: 'text-layer', reportHash: 'mirror-report', page: 1, region: area }),
  ]);
  expect(proposals[0]).not.toHaveProperty('confirmedBy');
});

it.each([['V1', 1, 'MAIN'], ['V4', 19, 'ANNEX']])('passes %s evidence and its printed scope to the readiness domain', async (variant, total, branch) => {
  const report = await readReport(reportFile(`variants/${variant}`));
  try {
    expect(report.proposals).toHaveLength(total);
    expect(report.scope?.branch).toBe(branch);
    const control: ComparisonControl = { kind: 'report', hash: report.sourceSha256, pageCount: report.pageCount,
      scope: report.scope, expectedLineIds: report.proposals.map((line) => line.id),
      confirmed: report.proposals.map((line) => confirmControlLine(line, 'Operator')) };
    const readiness = comparisonReadiness({ mappingConfirmed: true, scopeConfirmed: true, scope: caseScope, control });
    expect(readiness).toMatchObject({ ready: true, scopeComparison: branch === 'MAIN' ? 'equal' : 'different' });
  } finally { await report.destroy(); }
});

it('keeps scoped evidence, keyed values, and both dates behind independent confirmation gates', () => {
  const proposal = keyedProposal('source', 1, area, { kind: 'total', total: 18 }, 'typed');
  expect(proposal.method).toBe('keyed');
  expect('independence' in proposal).toBe(false);
  expect(() => confirmControlLine(proposal, ' ')).toThrow(/reviewer/u);
  expect(() => keyedProposal('source', 1, { ...area, width: 1 }, { kind: 'total', total: 18 }, 'typed')).toThrow();
  const confirmed = confirmControlLine(proposal, '  OP  ');
  expect(confirmed).toMatchObject({ confirmedBy: 'OP', independence: 'parser-independent', reportHash: 'source' });
  const baseline = { mappingConfirmed: true, scopeConfirmed: true, scope: caseScope };
  const control = { kind: 'report' as const, hash: 'source', scope: { branch: 'MAIN', controlDate: '2026-04-18' },
    pageCount: 1, expectedLineIds: ['typed'], confirmed: [confirmed] };
  const ready = (overrides: Partial<typeof baseline> = {}, changes: Partial<Extract<ComparisonControl, { kind: 'report' }>> = {}) =>
    comparisonReadiness({ ...baseline, ...overrides, control: { ...control, ...changes } }).ready;
  expect(ready()).toBe(true);
  const padded = comparisonReadiness({ ...baseline, control: { ...control, scope: { ...control.scope, branch: ' MAIN ' } } });
  expect(padded).toMatchObject({ ready: true, scopeComparison: 'equal' });
  expect(ready({ mappingConfirmed: false })).toBe(false);
  expect(ready({ scopeConfirmed: false })).toBe(false);
  expect(ready({ scope: { ...caseScope, cutoverDate: '' } })).toBe(false);
  expect(ready({ scope: { ...caseScope, controlDate: '' } })).toBe(false);
  expect(ready({}, { scope: null })).toBe(false);
  expect(ready({}, { confirmed: [] })).toBe(false);
  expect(ready({}, { confirmed: [{ ...confirmed, reportHash: 'different' } as ControlLine] })).toBe(false);
  expect(comparisonReadiness({ ...baseline, control: { kind: 'source-only' } })).toMatchObject({ ready: true, scopeComparison: 'source-only' });
});

it('does not guess an ambiguous report scope or silently deduplicate duplicate printed loans', () => {
  const lines = [
    'Loans outstanding · Branch MAIN · as at 18/04/2026',
    'Loans outstanding · Branch ANNEX · as at 18/04/2026',
    'Loans outstanding · Branch MAIN · as at 18/04/2026',
    'L-1001 T-001 Claw hammer M-0001 28/03/2026',
    'L-1001 T-001 Claw hammer M-0001 28/03/2026',
    'L-1002 T-002 Spade M-0002 30/02/2026',
    'Loans outstanding: 9007199254740992',
  ].map((text, i) => ({ text, page: 1, region: { ...area, y: 0.1 + 0.1 * i } }));
  const result = parseControlProposals(lines, 'report-test');
  expect(result.scope).toBeNull();
  expect(result.proposals).toHaveLength(2);
  expect(result.proposals[0].id).not.toBe(result.proposals[1].id);
  expect(result.proposals[0]).toMatchObject({ item: 'T-001', loanId: 'L-1001' });
});

it('previews distinct value classes from golden and N7 source rows with offsets', () => {
  const mapping: TableMapping = {
    role: 'loans', schemaFingerprint: 'test', codePage: 'cp850',
    fields: { loanId: 'LOANNO', itemCode: 'TOOLNO', borrowerRef: 'MEMBER', branch: 'BRANCH', issueDate: 'DATEOUT', returnDate: 'DATEIN' },
    noRecordedReturn: { blank: true, null: false, zeroDate: false },
  };
  const preview = (file: string) => sampleValues(adaptDbf({ bytes: read(file), role: 'loans', sourceSha256: file }), mapping);
  const golden = preview('golden/cedar-street/profile-a/LOANS.DBF');
  expect(golden.map((item) => item.label)).toEqual(expect.arrayContaining(['Blank', 'Filled', 'Earliest issue', 'Latest issue']));
  const negative = preview('negative/N7/profile-b/LOANS.DBF');
  expect(negative.map((item) => item.label)).toEqual(expect.arrayContaining(['Blank', 'Null flag', 'Malformed', 'Filled']));
  const malformed = negative.find((item) => item.label === 'Malformed');
  expect(malformed?.value.locator).toMatchObject({ recordOrdinal: 23, field: 'DATEIN', byteRange: { length: 8 } });
  expect(new Set(negative.map((sample) => sample.label)).size).toBe(negative.length);
  expect(normalizeItemAlias(' t-007 ')).toBe(normalizeItemAlias('T7'));
});

it('gates PDF evaluation and active forms and uses a production CSP without eval', () => {
  const [major, minor, patch] = reportPdfVersion.split('.').map(Number);
  expect(major > 4 || (major === 4 && (minor > 2 || (minor === 2 && patch >= 67)))).toBe(true);
  expect(reportPdfOptions).toMatchObject({ isEvalSupported: false, enableXfa: false, useWasm: false });
  const page = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const policy = page.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/u)?.[1];
  expect(policy).toContain("script-src 'self'");
  expect(policy).toContain("object-src 'none'");
  expect(policy).not.toContain('unsafe-eval');
});

it('opens an image as keyed-only evidence without assigning a scope', async () => {
  const pixels = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nqUAAAAASUVORK5CYII=', 'base64');
  const report = await readReport(new File([new Uint8Array(pixels)], 'Control scan.png'));
  try {
    expect(report).toMatchObject({ kind: 'scan', width: 1, height: 1, proposals: [], scope: null, pageCount: 1 });
    expect(report.sourceSha256).toMatch(/^[a-f0-9]{64}$/u);
  } finally { await report.destroy(); }
});

it('prepares a detached handoff with raw source identities and confirmed evidence', () => {
  const line = confirmControlLine(keyedProposal('report', 1, area, { kind: 'total', total: 18 }, 'line'), 'Reviewer');
  const scope = { ...caseScope, branch: 'MAIN ' };
  const mapping: Extract<TableMapping, { role: 'loans' }> = {
    role: 'loans', schemaFingerprint: 'loans-schema', codePage: 'cp850',
    fields: { loanId: 'LOANNO', itemCode: 'TOOLNO', borrowerRef: 'MEMBER', branch: 'BRANCH', issueDate: 'DATEOUT', returnDate: 'DATEIN' },
    noRecordedReturn: { blank: true, null: false, zeroDate: false },
  };
  const result = prepareComparison({ mappingConfirmed: true, scopeConfirmed: true, scope,
    control: { kind: 'report', hash: 'report', scope: { branch: 'ANNEX', controlDate: '2026-04-18' },
      pageCount: 1, expectedLineIds: ['line'], confirmed: [line] } }, [
    { role: 'catalogue', sha256: 'catalogue', schemaFingerprint: 'catalogue-schema',
      mapping: { role: 'catalogue', schemaFingerprint: 'catalogue-schema', codePage: 'cp850', fields: { itemCode: 'TOOLNO', branch: 'BRANCH' } } },
    { role: 'loans', sha256: 'loans', schemaFingerprint: 'loans-schema', mapping,
      memo: { state: 'structurally-consistent', hash: 'loan-memo' } },
  ]);
  expect(result).toMatchObject({ scope: { branch: 'MAIN' }, scopeComparison: 'different',
    sources: [{ sha256: 'catalogue' }, { sha256: 'loans', memo: { hash: 'loan-memo' } }],
    control: { hash: 'report', scope: { branch: 'ANNEX' }, confirmed: [line] } });
  scope.branch = 'Changed';
  line.region.x = 0;
  expect(result.scope.branch).toBe('MAIN');
  expect(result.control.kind === 'report' && result.control.confirmed[0].region.x).toBe(area.x);
});
