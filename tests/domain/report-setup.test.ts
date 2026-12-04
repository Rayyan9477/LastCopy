import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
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
import { mappingProblems, parseCharacterDate } from '../../src/domain/mapping.ts';
import type { AdapterResult } from '../../src/formats/types.ts';
import fc from 'fast-check';
import { createHash } from 'node:crypto';
import { groupPageText, readableTextItems, unplacedPagesNotice } from '../../src/evidence/pdf-text.ts';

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

// `isEvalSupported: false` has no effect in pdfjs-dist 6.5.438. The CSP assertion below is the protection against eval.
it('pins a patched PDF reader, disables XFA and excludes unsafe-eval in the production CSP', () => {
  const [major, minor, patch] = reportPdfVersion.split('.').map(Number);
  expect(major > 4 || (major === 4 && (minor > 2 || (minor === 2 && patch >= 67)))).toBe(true);
  expect(reportPdfOptions).toMatchObject({ enableXfa: false, useWasm: false });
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

// C4: rotated pages. The PDFs are built in memory; the fixture bytes are never touched.
const rotatedRows: [number, string][] = [
  [740, 'Loans outstanding \\267 Branch MAIN \\267 as at 18/04/2026'],
  [700, 'L-1001 T-001 Claw hammer M-0001 28/03/2026'],
  [680, 'L-1002 T-002 Spade M-0002 30/03/2026'],
  [660, 'L-1003 T-003 Level M-0003 01/04/2026'],
  [600, 'Loans outstanding: 3'],
];
function plainPdf(rotate: number): File {
  const content = rotatedRows.map(([y, text]) => `BT /F1 10 Tf 1 0 0 1 72 ${y} Tm (${text}) Tj ET`).join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Rotate ${rotate} /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 6\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new File([new Uint8Array(Buffer.from(out, 'latin1'))], `rotated-${rotate}.pdf`);
}
type Box = { x: number; y: number; width: number; height: number };
// Where a clockwise page rotation puts a box that was measured on the unrotated page (all values normalized, y down).
const rotateBox = (box: Box, angle: number): Box => {
  const { x, y, width, height } = box;
  if (angle === 90) return { x: 1 - (y + height), y: x, width: height, height: width };
  if (angle === 180) return { x: 1 - (x + width), y: 1 - (y + height), width, height };
  if (angle === 270) return { x: y, y: 1 - (x + width), width: height, height: width };
  return box;
};

it.each([0, 90, 180, 270])('reads a one-page PDF with /Rotate %i in the same row order with display-frame bounds', async (angle) => {
  const base = await readReport(plainPdf(0));
  const report = await readReport(plainPdf(angle));
  try {
    expect(base.proposals).toHaveLength(4);
    if (report.kind !== 'pdf') throw new Error('Expected a PDF report.');
    expect((await report.document.getPage(1)).rotate).toBe(angle);
    expect(report.scope).toEqual({ branch: 'MAIN', controlDate: '2026-04-18' });
    expect(report.notice).toBeUndefined();
    expect(report.proposals.map((line) => line.kind === 'loan' ? line.loanId : `total ${line.kind === 'total' ? line.total : ''}`))
      .toEqual(['L-1001', 'L-1002', 'L-1003', 'total 3']);
    expect(report.proposals.every((line) => validRegion(line.region) && line.reportHash === report.sourceSha256)).toBe(true);
    report.proposals.forEach((line, i) => {
      const expected = rotateBox(base.proposals[i].region, angle);
      for (const key of ['x', 'y', 'width', 'height'] as const) expect(line.region[key]).toBeCloseTo(expected[key], 4);
    });
    // The source is a different byte string from the fixture report and from the other angles.
    const fixture = createHash('sha256').update(read(`golden/cedar-street/report/${filename}`)).digest('hex');
    expect(report.sourceSha256).not.toBe(fixture);
    if (angle !== 0) expect(report.sourceSha256).not.toBe(base.sourceSha256);
  } finally { await report.destroy(); await base.destroy(); }
});

it('notices readable text that cannot be placed, and maps a mirrored base frame without dropping rows', () => {
  const item = { str: 'L-1001 T-001 Claw hammer M-0001 28/03/2026', width: 100, height: 10, transform: [1, 0, 0, 1, 72, 700] };
  const mirrored = { width: 612, height: 792, convertToViewportPoint: (x: number, y: number) => [612 - x, 792 - y] };
  expect(readableTextItems([item, { str: '  ', width: 1, height: 1, transform: [1, 0, 0, 1, 0, 0] }, {}])).toBe(1);
  expect(groupPageText([item], mirrored, 2)).toEqual([]);
  expect(unplacedPagesNotice([2])).toMatch(/page 2/u);
  expect(unplacedPagesNotice([2, 5])).toMatch(/pages 2, 5.*key the control lines/u);
  const upright = { width: 612, height: 792, convertToViewportPoint: (x: number, y: number) => [x, 792 - y], convertToPdfPoint: (x: number, y: number) => [x, 792 - y] };
  const [line] = groupPageText([item], mirrored, 2, upright);
  expect(line.text).toBe(item.str);
  expect(validRegion(line.region)).toBe(true);
});

// Release hardening R4/C10: intake accepts the same 0..99 century pivots that case-basis decode accepts (see release.test.ts).
// The result is a minimal in-memory stand-in: mappingProblems reads only the role and field list.
describe('R4/C10 century pivot range at mapping intake', () => {
  const fieldOf = (name: string, type: 'C' | 'D') => ({ name, type, supported: true, system: false });
  const result = { role: 'loans', fields: [fieldOf('LOANNO', 'C'), fieldOf('TOOLNO', 'C'), fieldOf('MEMBER', 'C'), fieldOf('BRANCH', 'C'),
    fieldOf('DATEOUT', 'C'), fieldOf('DATEIN', 'C')] } as unknown as AdapterResult;
  const mappingWith = (centuryPivot: number): Extract<TableMapping, { role: 'loans' }> => ({
    role: 'loans', schemaFingerprint: 'test', codePage: 'cp850',
    fields: { loanId: 'LOANNO', itemCode: 'TOOLNO', borrowerRef: 'MEMBER', branch: 'BRANCH', issueDate: 'DATEOUT', returnDate: 'DATEIN' },
    characterDatePolicy: { format: 'DD/MM/YY', centuryPivot }, noRecordedReturn: { blank: true, null: false, zeroDate: false },
  });

  it('R4/C10 accepts every integer pivot 0..99 and reads two-digit years with it', () => {
    fc.assert(fc.property(fc.integer({ min: 0, max: 99 }), fc.integer({ min: 0, max: 99 }), (pivot, year) => {
      expect(mappingProblems(mappingWith(pivot), result, 'test')).toEqual([]);
      const text = '15/04/' + String(year).padStart(2, '0');
      expect(parseCharacterDate(text, { format: 'DD/MM/YY', centuryPivot: pivot }))
        .toBe((year < pivot ? 2000 + year : 1900 + year) + '-04-15');
    }), { seed: 271112 });
  });

  it.each([100, -1, 1.5, Number.NaN])('R4/C10 rejects pivot %s at intake and when parsing', (pivot) => {
    expect(mappingProblems(mappingWith(pivot), result, 'test')).toEqual(['issueDate requires an explicit character date policy.',
      'returnDate requires an explicit character date policy.']);
    expect(parseCharacterDate('15/04/26', { format: 'DD/MM/YY', centuryPivot: pivot })).toBeNull();
  });
});
