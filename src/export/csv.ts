import type { BusinessRecords } from './records.ts';
import { textBytes } from '../persistence/validation.ts';

export function csvCell(value: string | null) {
  const text = value ?? '';
  const safe = /^[\t\r\n]|^\s*[=+\-@]/u.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function reviewCsv(records: BusinessRecords) {
  const header = ['record', 'physical_row', 'id', 'item_code', 'description', 'borrower_ref', 'issue_date', 'return_state',
    'return_date', 'disposition', 'corroboration', 'source_sha256', 'byte_start', 'byte_length'];
  const rows = [...records.catalogue, ...records.loans].map((row) => {
    const catalogue = row.kind === 'catalogue';
    const location = row.locators[0];
    return [row.kind, row.key, catalogue ? row.itemCode : row.loanId, row.itemCode, catalogue ? row.displayLabel : null,
      catalogue ? null : row.borrowerRef, catalogue ? null : row.issueDate, catalogue ? null : row.returnState,
      catalogue ? null : row.returnDate, row.disposition, row.corroboration, location.sourceSha256,
      String(location.byteRange.start), String(location.byteRange.length)];
  });
  return textBytes.encode([header, ...rows].map((row) => row.map(csvCell).join(',') + '\r\n').join(''));
}
