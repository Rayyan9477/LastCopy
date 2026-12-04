import { useState } from 'react';
import type { DisposedRow, Issue, ReviewBase, RowKey } from '../../domain/review-types.ts';
import type { ControlLine } from '../../evidence/control-lines.ts';
import type { LocalReport } from '../../evidence/report.ts';
import { ReportView } from '../setup/report-view.tsx';

export const rowLabel = (key: RowKey) => (key.startsWith('loans:') ? 'Loan R' : 'Catalogue R') + key.split(':')[1];
export function relevantLines(base: ReviewBase, issue: Issue) {
  const rows = issue.rows.map((key) => base.rowIndex.get(key));
  return base.lines.filter((line) => issue.lineIds?.includes(line.id) || (line.kind === 'loan'
    && (line.loanId === issue.subject || rows.some((row) => row?.role === 'loans'
      && ((line.loanId === row.id) || (row.deleted && row.item === line.item && row.issueDate === line.issueDate))))));
}

export function RowCard({ row }: { row: DisposedRow }) {
  return <article className="record-card">
    <div className="card-title"><h3>{rowLabel(row.key)} · {row.id ?? 'Unknown ID'}</h3><span className={'tag ' + (row.disposition === 'held' ? 'caution' : '')}>
      {row.disposition.replaceAll('-', ' ')}</span></div>
    <dl className="record-values">
      <div><dt>Item</dt><dd>{row.item || 'Unknown'}{row.effectiveItem !== row.item && ' → ' + row.effectiveItem}</dd></div>
      {row.label && <div><dt>Description</dt><dd>{row.label}</dd></div>}
      {row.role === 'loans' && <>
        <div><dt>Borrower</dt><dd>{row.borrower || 'Unknown'}</dd></div>
        <div><dt>Issued</dt><dd>{row.issueDate || 'Unknown'}</dd></div>
        <div><dt>Return</dt><dd>{row.returnDate || (row.effectiveReturnState === 'closed-by-evidence' ? 'Closed by evidence' : row.returnState === 'none-recorded' ? 'No recorded return' : 'Unknown')}</dd></div>
      </>}
      <div><dt>Source</dt><dd>{row.deleted ? 'Deletion flag set' : row.deleted === null ? 'Unknown deletion flag' : 'Active'} · bytes {row.locator.byteRange.start}–{row.locator.byteRange.start + row.bytes.length - 1}</dd></div>
    </dl>
    <details className="raw-row"><summary>Source bytes and locator</summary>
      <p><code>{row.locator.sourceSha256}</code></p>
      <div className="byte-grid">
        <span><strong>Deletion flag</strong><code>{hex(row.bytes.subarray(0, 1))}</code></span>
        {row.fields.map(({ name, offset, length, type }) => <span key={name}>
          <strong>{name}{type === 'M' ? ' · memo pointer' : ''}</strong><code>{hex(row.bytes.subarray(offset, offset + length))}</code>
        </span>)}
      </div>
      {row.memoLimited && <p>A memo on this row exceeds the 64 KiB read limit. Its pointer bytes remain available above.</p>}
      {row.memo && <div><p>Memo bytes at {row.memo.locator.byteRange.start} · <code>{row.memo.locator.sourceSha256}</code></p>
        <p>{row.memo.text?.slice(0, 1000) || 'No decoded memo text available.'}</p></div>}
    </details>
  </article>;
}
const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0').toUpperCase()).join(' ');

export function IssueEvidence({ lines, report }: { lines: ControlLine[]; report: LocalReport | null }) {
  const [selected, setSelected] = useState('');
  const line = lines.find(({ id }) => id === selected) ?? lines[0];
  return <aside className="card review-evidence" aria-label="Printed evidence">
    <h2>Printed evidence</h2>
    {line ? <>
      {lines.length > 1 && <label>Report line<select value={line.id} onChange={(event) => setSelected(event.target.value)}>
        {lines.map((item) => <option key={item.id} value={item.id}>{item.kind === 'loan' ? item.loanId + ' · ' + item.item : 'Printed total'}</option>)}
      </select></label>}
      <p className="printed-value">{line.kind === 'loan' ? line.loanId + ' · ' + line.item + ' · ' + line.issueDate : line.total + ' printed loans'}</p>
      <p className="muted">Page {line.page} · Confirmed by {line.confirmedBy}</p>
      {report && <ReportView report={report} page={line.page} region={line.region} />}
    </> : <p className="muted">No confirmed printed line for this selection.</p>}
  </aside>;
}
