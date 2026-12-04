import { describe, expect, it } from 'vitest';
import { groupPageText } from '../../src/evidence/pdf-text.ts';
import { readReport } from '../../src/evidence/report.ts';

function buildMinimalPdf(contentStream: string, options: { width?: number; height?: number; rotate?: number } = {}): File {
  const width = options.width ?? 612;
  const height = options.height ?? 792;
  const rotate = options.rotate ?? 0;
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}]${rotate ? ` /Rotate ${rotate}` : ''} /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    `5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return new File([new TextEncoder().encode(pdf)], 'test-report.pdf', { type: 'application/pdf' });
}

const uprightViewport = (width = 612, height = 792) => ({
  width,
  height,
  convertToViewportPoint: (x: number, y: number) => [x, height - y],
  convertToPdfPoint: (x: number, y: number) => [x, height - y],
});

const rot90Viewport = (width = 792, height = 612) => ({
  width,
  height,
  convertToViewportPoint: (x: number, y: number) => [y, x],
});

describe('N7 and N21 PDF text orientation, split runs, jitter and fallback notice', () => {
  it('groups sideways text (advance vector along +Y) in its local reading frame and projects valid boxes', () => {
    const items = [
      { str: 'L-1001', width: 40, height: 10, transform: [0, 10, -10, 0, 100, 100] },
      { str: 'T-001', width: 30, height: 10, transform: [0, 10, -10, 0, 100, 150] },
      { str: 'M-0001', width: 40, height: 10, transform: [0, 10, -10, 0, 100, 200] },
      { str: '28/03/2026', width: 60, height: 10, transform: [0, 10, -10, 0, 100, 250] },
      { str: 'L-1002', width: 40, height: 10, transform: [0, 10, -10, 0, 120, 100] },
      { str: 'T-002', width: 30, height: 10, transform: [0, 10, -10, 0, 120, 150] },
    ];
    const lines = groupPageText(items, uprightViewport(), 1);
    expect(lines.map((line) => line.text)).toEqual([
      'L-1001 T-001 M-0001 28/03/2026',
      'L-1002 T-002',
    ]);
    for (const line of lines) {
      expect(line.region.x).toBeGreaterThanOrEqual(0);
      expect(line.region.y).toBeGreaterThanOrEqual(0);
      expect(line.region.x + line.region.width).toBeLessThanOrEqual(1);
      expect(line.region.y + line.region.height).toBeLessThanOrEqual(1);
      expect(line.region.width).toBeGreaterThan(0);
      expect(line.region.height).toBeGreaterThan(0);
    }

    const rotatedLines = groupPageText(items, rot90Viewport(), 1, uprightViewport());
    expect(rotatedLines.map((line) => line.text)).toEqual([
      'L-1001 T-001 M-0001 28/03/2026',
      'L-1002 T-002',
    ]);
    expect(rotatedLines[0].region.width).toBeGreaterThan(rotatedLines[0].region.height);
  });

  it('joins mid-token split runs without adding a space while preserving column gaps and trailing spaces', () => {
    const items = [
      { str: 'L-10', width: 22, height: 10, transform: [10, 0, 0, 10, 50, 700] },
      { str: '01', width: 12, height: 10, transform: [10, 0, 0, 10, 72.5, 700] },
      { str: 'T-001 ', width: 34, height: 10, transform: [10, 0, 0, 10, 100, 700] },
      { str: 'M-0001', width: 38, height: 10, transform: [10, 0, 0, 10, 134, 700] },
      { str: '28/03/2026', width: 55, height: 10, transform: [10, 0, 0, 10, 185, 700] },
    ];
    const lines = groupPageText(items, uprightViewport(), 1);
    expect(lines.map((line) => line.text)).toEqual(['L-1001 T-001 M-0001 28/03/2026']);
  });

  it('tolerates bounded baseline jitter (2.5 pt on 10 pt text) without merging distinct rows', () => {
    const items = [
      { str: 'L-1001', width: 35, height: 10, transform: [10, 0, 0, 10, 50, 700] },
      { str: 'T-001', width: 30, height: 10, transform: [10, 0, 0, 10, 100, 702.5] },
      { str: 'L-1002', width: 35, height: 10, transform: [10, 0, 0, 10, 50, 686] },
    ];
    const lines = groupPageText(items, uprightViewport(), 1);
    expect(lines.map((line) => line.text)).toEqual(['L-1001 T-001', 'L-1002']);
  });

  it('groups a line whose fragments shift two points above and below the nominal baseline', () => {
    const items = [
      { str: 'L-1001', width: 35, height: 10, transform: [10, 0, 0, 10, 50, 698] },
      { str: 'T-001', width: 30, height: 10, transform: [10, 0, 0, 10, 100, 702] },
      { str: 'L-1002', width: 35, height: 10, transform: [10, 0, 0, 10, 50, 688] },
    ];
    expect(groupPageText(items, uprightViewport(), 1).map(({ text }) => text))
      .toEqual(['L-1001 T-001', 'L-1002']);
  });

  it.each([[8, 2], [10, 2.5], [12, 3]])('proposes adjacent %i pt rows with ±%s pt baseline jitter', async (size, jitter) => {
    const commands = ['BT', `/F1 ${size} Tf`,
      '1 0 0 1 40 740 Tm (Loans outstanding \\267 Branch MAIN \\267 as at 18/04/2026) Tj'];
    for (const [index, baseline] of [700, 700 - size * 1.2].entries()) {
      commands.push(`1 0 0 1 40 ${baseline - jitter} Tm (L-100${index + 1}) Tj`,
        `1 0 0 1 110 ${baseline + jitter} Tm (T-00${index + 1}) Tj`,
        `1 0 0 1 175 ${baseline} Tm (Claw hammer) Tj`,
        `1 0 0 1 275 ${baseline} Tm (M-000${index + 1}) Tj`,
        `1 0 0 1 340 ${baseline + jitter} Tm (28/03/2026) Tj`);
    }
    commands.push('1 0 0 1 40 650 Tm (Loans outstanding: 2) Tj', 'ET');
    const report = await readReport(buildMinimalPdf(commands.join('\n')));
    try {
      expect(report.proposals).toEqual([
        expect.objectContaining({ kind: 'loan', loanId: 'L-1001', item: 'T-001', issueDate: '2026-03-28' }),
        expect.objectContaining({ kind: 'loan', loanId: 'L-1002', item: 'T-002', issueDate: '2026-03-28' }),
        expect.objectContaining({ kind: 'total', total: 2 }),
      ]);
    } finally {
      await report.destroy();
    }
  });

  it('keeps the full extent of overlapping runs in the evidence locator', () => {
    const lines = groupPageText([
      { str: 'Wide first run', width: 120, height: 10, transform: [10, 0, 0, 10, 40, 700] },
      { str: 'Narrow', width: 12, height: 10, transform: [10, 0, 0, 10, 60, 700] },
    ], uprightViewport(), 1);
    expect(lines).toHaveLength(1);
    expect(lines[0].region.x * 612).toBeCloseTo(40);
    expect((lines[0].region.x + lines[0].region.width) * 612).toBeCloseTo(160);
  });

  it('keeps heavily overlapping stacked text in separate rows at the widened tolerance', () => {
    const lines = groupPageText([
      { str: 'L-1001 T-001', width: 105, height: 10, transform: [10, 0, 0, 10, 50, 700] },
      { str: 'L-1002 T-002', width: 105, height: 10, transform: [10, 0, 0, 10, 50, 695] },
    ], uprightViewport(), 1);
    expect(lines.map(({ text }) => text)).toEqual(['L-1001 T-001', 'L-1002 T-002']);
  });

  it('estimates bounds without spreading every text run as a function argument', () => {
    const item = { str: '.', width: 1, height: 10, transform: [10, 0, 0, 10, 50, 700] };
    const lines = groupPageText(Array.from({ length: 150_000 }, () => item), uprightViewport(), 1);
    expect(lines).toHaveLength(1);
    expect(lines[0].text).toHaveLength(150_000);
    expect(lines[0].region.width * 612).toBeCloseTo(1);
  });

  it('releases the PDF task after the text extraction budget is exceeded', async () => {
    const commands = ['BT /F1 1 Tf'];
    for (let row = 0; row < 300; row++) {
      for (let col = 0; col < 150; col++) commands.push(`1 0 0 1 ${col * 20} ${800 - row * 2} Tm (x) Tj`);
    }
    commands.push('ET');
    const report = await readReport(buildMinimalPdf(commands.join('\n'), { width: 3000, height: 800 }));
    try {
      expect(report.notice).toMatch(/text layer exceeds the extraction limit/u);
      expect(report.proposals).toEqual([]);
    } finally {
      await report.destroy();
    }
  });

  it('extracts sideways landscape report proposals via readReport and emits a fallback notice when text yields no proposals', async () => {
    const sidewaysStream = [
      'BT',
      '/F1 10 Tf',
      '0 1 -1 0 80 60 Tm (Loans outstanding \\267 Branch NORTH \\267 as at 18/04/2026) Tj',
      '0 1 -1 0 110 60 Tm (L-1001 T-001 Claw hammer M-0001 28/03/2026) Tj',
      '0 1 -1 0 130 60 Tm (Loans outstanding: 1) Tj',
      'ET',
    ].join('\n');
    const sidewaysReport = await readReport(buildMinimalPdf(sidewaysStream));
    try {
      expect(sidewaysReport.scope).toEqual({ branch: 'NORTH', controlDate: '2026-04-18' });
      expect(sidewaysReport.proposals.map((p) => p.kind === 'loan' ? p.loanId : `total:${p.total}`)).toEqual(['L-1001', 'total:1']);
      expect(sidewaysReport.notice).toBeUndefined();
    } finally {
      await sidewaysReport.destroy();
    }

    const unproposedStream = 'BT /F1 10 Tf 1 0 0 1 72 700 Tm (No structured rows here) Tj ET';
    const unproposedReport = await readReport(buildMinimalPdf(unproposedStream));
    try {
      expect(unproposedReport.scope).toBeNull();
      expect(unproposedReport.proposals).toEqual([]);
      expect(unproposedReport.notice).toMatch(/no scope or control lines could be proposed/iu);
    } finally {
      await unproposedReport.destroy();
    }
  });
});
