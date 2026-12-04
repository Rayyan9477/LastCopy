import type { Manifest } from './manifest.ts';
import type { BusinessRecords } from './records.ts';
import type { Journal, RowKey } from '../domain/review-types.ts';
import type { ReleaseBasis } from '../persistence/case-basis.ts';
import type { ReviewRun } from '../domain/reconcile.ts';
import { verificationRows } from './verification-sheet.ts';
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
function documentStart(title: string) {
  return '<!doctype html>\n<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">'
    + '<title>' + escape(title) + '</title><style>' + styles + '</style><main><h1>' + escape(title) + '</h1>';
}
const documentEnd = '</main></html>\n';
function documentBytes(title: string, content: string) {
  return textBytes.encode(documentStart(title) + content + documentEnd);
}

export function isPassivePrintDocument(html: string, title: string, manifest: Manifest): boolean {
  const start = documentStart(title);
  if (!html.startsWith(start) || !html.endsWith(documentEnd)) return false;
  const body = html.slice(start.length, -documentEnd.length);
  const allowed = /<\/?(?:p|strong|div|code|h2|table|thead|tbody|tr|td|th|ul|li)>|<div class="digests">|<p class="signature">|<th scope="col">/gu;
  return body.startsWith(printContext(manifest)) && !/[<>]/u.test(body.replace(allowed, ''))
    && digests(manifest).every((hash) => body.includes(hash));
}
export function printContainsHeldRows(html: string, records: BusinessRecords, sheet: boolean): boolean {
  const byKey = new Map([...records.loans, ...records.catalogue].map((row) => [row.key, row]));
  const remaining = new Map<string, string>();
  for (const entry of records.exceptions) {
    if (entry.kind !== 'row' || entry.disposition !== 'held') continue;
    const row = byKey.get(entry.key);
    const id = (row?.kind === 'loan' ? row.loanId : row?.itemCode) ?? (sheet ? 'Unknown ID' : 'Unknown');
    remaining.set(escape(entry.key + ' / ' + id), escape(entry.nextAction));
  }
  const actionColumn = sheet && html.includes('<th scope="col">Check requested</th>') ? 2 : 3;
  for (const [, row] of html.matchAll(/<tr>(.*?)<\/tr>/gsu)) {
    if (!remaining.size) break;
    const cells = [...row.matchAll(/<td>([^<]*)<\/td>/gu)].map(([, cell]) => cell);
    if (cells.length !== (sheet ? 5 : 4)) continue;
    const action = remaining.get(cells[0]);
    if (action !== undefined && (sheet ? cells[actionColumn].includes(action) : cells[1] === 'held' && cells[3] === action)) {
      remaining.delete(cells[0]);
    }
  }
  return remaining.size === 0;
}

// Both supported layouts list risk rows and then draw up to two other accepted open loans.
export function printContainsSheetSample(html: string, records: BusinessRecords, controlDate: string): boolean {
  const bodies = [...html.matchAll(/<tbody>(.*?)<\/tbody>/gsu)];
  if (bodies.length !== 1) return false;
  const legacy = html.includes('<th scope="col">Check requested</th>');
  const open = new Map(records.loans.filter(({ disposition }) => disposition === 'accepted-open')
    .map((row) => [escape(row.key + ' / ' + row.loanId), row]));
  const required = new Set([...open].filter(([, row]) => row.issueDate && row.issueDate > controlDate).map(([key]) => key));
  const held = new Set([...records.catalogue, ...records.loans].filter(({ disposition }) => disposition === 'held')
    .map((row) => escape(row.key + ' / ' + ((row.kind === 'loan' ? row.loanId : row.itemCode) ?? 'Unknown ID'))));
  const seen = new Set<string>();
  let sampled = 0;
  let draws = 0;
  for (const [, entry] of bodies[0][1].matchAll(/<tr>(.*?)<\/tr>/gsu)) {
    const cells = [...entry.matchAll(/<td>([^<]*)<\/td>/gu)].map(([, cell]) => cell);
    const [key, item, borrower, check] = cells;
    if (cells.length !== 5 || seen.has(key)) return false;
    seen.add(key);
    if (held.has(key)) continue;
    const loan = open.get(key);
    if (!loan) return false;
    const expectedItem = escape(loan.itemCode);
    if (item !== expectedItem && (legacy || !item.startsWith(expectedItem + ' · '))) return false;
    if (!legacy) {
      if (borrower !== escape(loan.borrowerRef ?? 'Unknown')) return false;
      const [reasons, action, extra] = check.split(' · ');
      if (action !== 'Confirm item status against source or shelf' || extra !== undefined) return false;
      const flags = reasons.split(', ');
      const draw = reasons === 'Deterministic draw';
      if (!draw && (flags.some((flag) => !['Code-page risk', 'Date-policy risk', 'Post-control issue date'].includes(flag))
          || new Set(flags).size !== flags.length)) return false;
      if (flags.includes('Post-control issue date') !== required.has(key)) return false;
      if (draw) draws += 1;
    }
    sampled += 1;
    required.delete(key);
  }
  const reportedRiskRows = sampled - draws;
  return required.size === 0 && sampled >= Math.min(2, open.size)
    && (legacy || draws === Math.min(2, open.size - reportedRiskRows));
}

const digestNames = ['Basis', 'Decisions', 'Business'];
const digests = (value: Manifest) => [value.basisDigest, value.decisionSetDigest, value.businessDigest];
function digestList(value: Manifest, short = false) {
  return '<div class="digests">' + digests(value).map((digest, index) => '<div>' + digestNames[index] + ' <code>'
    + escape(short ? digest.slice(0, 12) : digest) + '</code></div>').join('') + '</div>';
}

function printContext(manifest: Manifest) {
  return '<p><strong>' + escape(manifest.label) + '</strong> · Control ' + escape(manifest.dates.control) + ' · Cutover '
    + escape(manifest.dates.cutover) + '</p>';
}

function handoffRecordedSections(manifest: Manifest, records: BusinessRecords, journal: Journal) {
  const issueEntries = records.exceptions.filter((entry) => entry.kind === 'issue')
    .filter(({ state }) => state === 'open' || state === 'held' || state === 'stale');
  const heldRows = new Set([...records.catalogue, ...records.loans].filter(({ disposition }) => disposition === 'held').map(({ key }) => key));
  const activeHolds = new Set(issueEntries.flatMap((issue) => issue.state === 'held' && issue.decisionRef ? [issue.decisionRef] : []));
  const owners = [...new Set(journal.decisions.flatMap((decision) =>
    activeHolds.has(decision.id) && decision.nextAction && decision.outcomes.some(({ key, outcome }) => outcome === 'hold' && heldRows.has(key))
      ? [decision.actor] : []))];
  const limits = '<h2>Limits and next owner</h2><ul>' + manifest.limits.map((limit) => '<li>' + escape(limit) + '</li>').join('') + '</ul>';
  const open = '<h2>Open issues</h2>' + (issueEntries.length
    ? table(['Issue', 'Subject', 'State', 'Reason', 'Next action'], issueEntries.map((entry) =>
      [entry.code, entry.subject, entry.state, entry.reason, entry.state === 'held' ? entry.nextAction : undefined]))
    : '<p>No open issues.</p>');
  return { limits, open, owner: owners.join(', ') || 'Archive reviewer' };
}

export function printContainsHandoffEvidence(html: string, manifest: Manifest, records: BusinessRecords, journal: Journal) {
  const { limits, open, owner } = handoffRecordedSections(manifest, records, journal);
  if (!html.includes('<h2>Open issues</h2>')) {
    return html.includes(limits + '<p>Next owner · '
      + escape(journal.decisions.findLast((decision) => decision.nextAction)?.actor ?? 'Archive reviewer') + '</p>');
  }
  return html.includes(limits + '<p>Next owner · ' + escape(owner) + '</p>') && html.includes(open);
}

export function printHandoff(manifest: Manifest, records: BusinessRecords, basis: ReleaseBasis, journal: Journal) {
  const { loans, catalogue } = manifest.ledger;
  const c = manifest.comparison;
  const { control, scope } = basis.prepared;
  const { limits, open, owner } = handoffRecordedSections(manifest, records, journal);
  const exceptions = records.exceptions.filter((entry) => entry.kind === 'row');
  const byKey = new Map([...records.catalogue, ...records.loans].map((record) => [record.key, record]));
  const identity = (key: RowKey) => {
    const record = byKey.get(key);
    return record?.kind === 'loan' ? record.loanId : record?.itemCode;
  };
  const movements = manifest.rollForward;
  const reportScope = control.kind === 'report' && control.scope ? control.scope.branch + ' · ' + control.scope.controlDate : 'Unavailable';
  const handoff = printContext(manifest) + digestList(manifest)
    + '<h2>Control comparison</h2><p>Case branch · ' + escape(scope.branch) + '</p><p>Printed scope · ' + escape(reportScope) + '</p><p>'
    + escape(c.level) + ' · ' + escape(c.state)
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
    + limits + '<p>Next owner · ' + escape(owner)
    + '</p><h2>Held and excluded rows</h2>'
    + table(['Physical row / ID', 'Disposition', 'Reason', 'Next action'], exceptions.map((entry) =>
      [entry.key + ' / ' + (identity(entry.key) ?? 'Unknown'), entry.disposition, entry.reason, entry.nextAction]))
    + open
    + '<h2>Accepted open-loan register</h2>' + table(['Loan', 'Tool', 'Borrower ref', 'Issued', 'Corroboration'], records.loans
      .filter(({ disposition }) => disposition === 'accepted-open').map((row) => [row.loanId, row.itemCode, row.borrowerRef, row.issueDate, row.corroboration]));
  return documentBytes('Archive handoff', handoff);
}

export function printOutputs(manifest: Manifest, records: BusinessRecords, run: ReviewRun, basis: ReleaseBasis, journal: Journal) {
  const verification = verificationRows(run);
  const sheet = printContext(manifest) + digestList(manifest, true) + '<p>Confirm each item or follow up with the borrower. Record the observation and date.</p>'
    + table(['Physical row / ID', 'Tool', 'Borrower ref', 'Selection and check', 'Result / date'], verification.map((row) =>
      [row.key + ' / ' + row.id, row.label ? row.item + ' · ' + row.label : row.item, row.borrower,
        row.reasons + ' · ' + row.action, '□ Present  □ Absent  □ Unclear  Date __________']))
    + '<p class="signature">Reviewer signature __________________________ · Date __________________</p>'
    + '<h2>Full release digests</h2>' + digestList(manifest);
  return {
    'handoff.html': printHandoff(manifest, records, basis, journal),
    'verification-sheet.html': documentBytes('Shelf-check verification sheet', sheet),
  };
}
