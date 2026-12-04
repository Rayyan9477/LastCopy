import { describe, expect, it } from 'vitest';
import { readReport } from '../../src/evidence/report.ts';

function assemblePdf(objects: string[], trailerExtra = ''): File {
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
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R ${trailerExtra}>>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return new File([new TextEncoder().encode(pdf)], 'recovery-test.pdf', { type: 'application/pdf' });
}

function twoPagePdfWithBadSecondKid(contentStream: string): File {
  return assemblePdf([
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n',
    `5 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    '6 0 obj\n42\nendobj\n',
  ]);
}

function encryptedPdf(): File {
  return assemblePdf(
    [
      '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
      '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
      '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\n',
      '4 0 obj\n<< /Filter /Standard /V 1 /R 2 /O (0123456789abcdef0123456789abcdef) /U (0123456789abcdef0123456789abcdef) /P -4 >>\nendobj\n',
    ],
    '/Encrypt 4 0 R /ID [<0123456789abcdef0123456789abcdef> <0123456789abcdef0123456789abcdef>] ',
  );
}

describe('Report PDF recovery and password handling', () => {
  it('keeps page 1 proposals, stable page numbers and unreadable-text notice when page 2 has an invalid kid reference', async () => {
    const stream = 'BT /F1 10 Tf 50 700 Td (L-1002 T-002 Cordless drill M-0002 29/03/2026) Tj ET';
    const report = await readReport(twoPagePdfWithBadSecondKid(stream));
    try {
      expect(report.kind).toBe('pdf');
      expect(report.pageCount).toBe(2);
      expect(report.notice).toBe('Part of the text layer could not be read. Inspect the pages and key any missing evidence.');
      expect(report.proposals).toEqual([
        expect.objectContaining({ kind: 'loan', loanId: 'L-1002', item: 'T-002', issueDate: '2026-03-29', page: 1 }),
      ]);
    } finally {
      await report.destroy();
    }
  });

  it('maps password-protected PDF errors to a clean UI-facing message', async () => {
    await expect(readReport(encryptedPdf())).rejects.toThrow(
      'This PDF is password-protected. Remove the password or attach a scan.',
    );
  });

  it('aborts cleanly when cancelled before reading completes', async () => {
    const controller = new AbortController();
    controller.abort();
    const stream = 'BT /F1 10 Tf 50 700 Td (L-1001 T-001 Claw hammer M-0001 28/03/2026) Tj ET';
    await expect(readReport(twoPagePdfWithBadSecondKid(stream), controller.signal)).rejects.toThrow();
  });
});
