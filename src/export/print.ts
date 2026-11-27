import type { Manifest } from './manifest.ts';
import type { BusinessRecords } from './records.ts';
import type { Journal, RowKey } from '../domain/review-types.ts';
import { textBytes } from '../persistence/validation.ts';

type Cell = string | number | null | undefined;
const escape = (value: Cell) => String(value ?? '').replace(/[&<>"']/gu, (letter) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[letter]!);
function table(headers: string[], rows: Cell[][]) {
  return '<table><thead><tr>' + headers.map((value) => '<th scope="col">' + escape(value) + '</th>').join('')
    + '</tr></thead><tbody>' + rows.map((row) => '<tr>' + row.map((value) => '<td>' + escape(value) + '</td>').join('') + '</tr>').join('')
    + '</tbody></table>';
}
const styles = '@page{margin:13mm}*{box-sizing:border-box}body{font:10pt/1.37 system-ui,sans-serif;color:#202b25;margin:0}'
  + 'main{max-width:180mm;margin:auto;padding:5mm}h1{font-size:22pt;margin:0 0 2mm}h2{font-size:13pt;margin:5mm 0 2mm}'
  + 'p{margin:2mm 0}.digests{margin:3mm 0;border:1px solid #bbb;padding:2mm;break-inside:avoid}'
  + 'code{font-size:8pt;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;table-layout:fixed}'
  + 'th,td{text-align:left;border:1px solid #bbb;padding:1.5mm;overflow-wrap:anywhere;vertical-align:top}'
  + 'thead{display:table-header-group}tr{break-inside:avoid}th{background:#edf0eb}.signature{margin-top:8mm}'
  + '@media print{main{max-width:none;padding:0}h2{break-after:avoid}}';
function documentBytes(title: string, content: string) {
  return textBytes.encode('<!doctype html>\n<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'
    + '<title>' + escape(title) + '</title><style>' + styles + '</style><main><h1>' + escape(title) + '</h1>' + content + '</main></html>\n');
}
const digestList = (value: Manifest) => '<div class="digests"><div>Basis <code>' + escape(value.basisDigest)
  + '</code></div><div>Decisions <code>' + escape(value.decisionSetDigest) + '</code></div><div>Business <code>' + escape(value.businessDigest) + '</code></div></div>';

export function printOutputs(manifest: Manifest, records: BusinessRecords, sample: RowKey[], journal: Journal) {
  const { loans, catalogue } = manifest.ledger;
  const c = manifest.comparison;
  const context = '<p><strong>' + escape(manifest.label) + '</strong> · Control ' + escape(manifest.dates.control) + ' · Cutover '
    + escape(manifest.dates.cutover) + '</p>' + digestList(manifest);
  const exceptions = records.exceptions.filter((entry) => entry.kind === 'row');
  const byKey = new Map([...records.catalogue, ...records.loans].map((record) => [record.key, record]));
  const exceptionsByKey = new Map(exceptions.map((entry) => [entry.key, entry]));
  const identity = (key: RowKey) => {
    const record = byKey.get(key);
    return record?.kind === 'loan' ? record.loanId : record?.itemCode;
  };
  const movements = manifest.rollForward;
  const handoff = context + '<h2>Control comparison</h2><p>' + escape(c.level) + ' · ' + escape(c.state)
    + ' · Accepted ' + escape(c.accepted) + ' · Printed ' + escape(c.report ?? 'unavailable') + ' · Possible total '
    + escape(c.possibleRange.join('–')) + ' · Explained differences ' + escape(c.explainedDifferences) + '</p>'
    + table(['Register', 'Physical', 'Accepted', 'Historical', 'Excluded', 'Held', 'Unread bytes'], [
      ['Loans', loans.physical, loans.accepted, loans.historical, loans.excluded, loans.held, loans.unreadBytes],
      ['Catalogue', catalogue.physical, catalogue.accepted, '—', catalogue.excluded, catalogue.held, catalogue.unreadBytes],
    ]) + (movements ? '<h2>Roll-forward</h2><p>' + escape(movements.opening + ' + ' + movements.issued.length + ' − '
      + movements.returned.length + ' − ' + movements.closedByEvidence.length + ' = ' + movements.closing)
      + '</p><p>Issued ' + escape(movements.issued.join(', ') || 'none') + ' · Returned '
      + escape(movements.returned.join(', ') || 'none') + ' · Closed by evidence '
      + escape(movements.closedByEvidence.join(', ') || 'none') + '</p>' : '')
    + '<h2>Limits and next owner</h2><ul>' + manifest.limits.map((limit) => '<li>' + escape(limit) + '</li>').join('')
    + '</ul><p>Next owner · ' + escape(journal.decisions.findLast((decision) => decision.nextAction)?.actor ?? 'Archive reviewer')
    + '</p><h2>Held and excluded rows</h2>'
    + table(['Physical row / ID', 'Disposition', 'Reason', 'Next action'], exceptions.map((entry) =>
      [entry.key + ' / ' + (identity(entry.key) ?? 'Unknown'), entry.disposition, entry.reason, entry.nextAction]))
    + '<h2>Accepted open-loan register</h2>' + table(['Loan', 'Tool', 'Borrower ref', 'Issued', 'Corroboration'], records.loans
      .filter(({ disposition }) => disposition === 'accepted-open').map((row) => [row.loanId, row.itemCode, row.borrowerRef, row.issueDate, row.corroboration]));
  const sheet = context + '<p>Confirm each item or follow up with the borrower. Record the observation and date.</p>'
    + table(['Physical row / ID', 'Item', 'Check requested', 'Result', 'Date / initials'], sample.map((key) => {
      const row = byKey.get(key);
      return [key + ' / ' + (identity(key) ?? 'Unknown'), row?.itemCode,
        exceptionsByKey.get(key)?.nextAction ?? (row?.disposition === 'held' ? 'Investigate held row' : 'Verify against source or shelf'),
        '□ Present  □ Absent  □ Unclear', '____________'];
    })) + '<p class="signature">Reviewer signature __________________________ · Date __________________</p>';
  return {
    'handoff.html': documentBytes('Archive handoff', handoff),
    'verification-sheet.html': documentBytes('Shelf-check verification sheet', sheet),
  };
}
