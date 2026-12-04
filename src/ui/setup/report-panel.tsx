import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { ControlProposal, Region } from '../../evidence/control-lines.ts';
import { ReportView } from './report-view.tsx';
import type { Setup } from './use-setup.ts';

const areaFields = [['x', 'Left'], ['y', 'Top'], ['width', 'Width'], ['height', 'Height']] as const;

function ScopePanel({ setup }: { setup: Setup }) {
  return <div className="scope-stack">
    <fieldset className="card scope-card"><legend>Case scope</legend>
      <div className="field-grid">
        <label>Case branch<input value={setup.scope.branch} maxLength={80}
          onChange={(event) => setup.setCaseScope({ ...setup.scope, branch: event.target.value })} /></label>
        <label>Control date<input type="date" value={setup.scope.controlDate}
          onChange={(event) => setup.setCaseScope({ ...setup.scope, controlDate: event.target.value })} /></label>
        <label>Cutover date<input type="date" value={setup.scope.cutoverDate}
          onChange={(event) => setup.setCaseScope({ ...setup.scope, cutoverDate: event.target.value })} /></label>
      </div>
      <button className="secondary" disabled={!setup.validScope} aria-disabled={setup.scopeConfirmed || undefined}
        onClick={() => { if (!setup.scopeConfirmed) setup.confirmScope(); }}>
        {setup.scopeConfirmed ? 'Case scope confirmed' : 'Confirm case scope and dates'}
      </button>
    </fieldset>
    {setup.report && !setup.sourceOnly && <fieldset className="card scope-card"><legend>Printed report scope</legend>
      <div className="field-grid">
        <label>Printed branch<input value={setup.reportScope.branch} maxLength={80}
          onChange={(event) => setup.setPrintedScope({ ...setup.reportScope, branch: event.target.value })} /></label>
        <label>Printed control date<input type="date" value={setup.reportScope.controlDate}
          onChange={(event) => setup.setPrintedScope({ ...setup.reportScope, controlDate: event.target.value })} /></label>
      </div>
      <button className="secondary" disabled={!setup.validReportScope} aria-disabled={setup.reportScopeConfirmed || undefined}
        onClick={() => { if (!setup.reportScopeConfirmed) setup.confirmReportScope(); }}>
        {setup.reportScopeConfirmed ? 'Report scope confirmed' : 'Confirm printed scope'}
      </button>
      {setup.scopeConfirmed && setup.readiness.scopeComparison === 'different' && <p className="alert">
        The report covers {setup.reportScope.branch} on {setup.reportScope.controlDate}. The case covers {setup.scope.branch} on {setup.scope.controlDate}.
      </p>}
    </fieldset>}
  </div>;
}

function KeyedLine({ setup, page, region, setRegion }: {
  setup: Setup; page: number; region: Region | null; setRegion: (next: Region) => void;
}) {
  const [kind, setKind] = useState<'loan' | 'total'>('total');
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? '');
    const area = Object.fromEntries(areaFields.map(([key]) => [key, Number(value(key)) / 100])) as unknown as Region;
    if (setup.addKeyed(page, area, kind === 'total' ? { kind, total: value('total').trim() ? Number(value('total')) : NaN }
        : { kind, loanId: value('loanId'), item: value('item'), issueDate: value('issueDate') })) {
      setRegion(area);
      event.currentTarget.reset();
    }
  }

  return <details className="keyed-card">
    <summary>Key a control line</summary>
    <form onSubmit={add}>
      <div className="field-grid">
        <label>Line type<select value={kind} onChange={(event) => setKind(event.target.value === 'loan' ? 'loan' : 'total')}>
          <option value="total">Control total</option><option value="loan">Open loan</option>
        </select></label>
        {kind === 'total' ? <label>Loan count<input name="total" type="number" min="0" required /></label> : <>
          <label>Keyed loan ID<input name="loanId" maxLength={96} required /></label>
          <label>Keyed item code<input name="item" maxLength={96} required /></label>
          <label>Keyed issue date<input name="issueDate" type="date" required /></label>
        </>}
      </div>
      <p className="muted">Region on page {page}, measured from the top-left corner in percent.</p>
      <div className="field-grid region-fields" key={`${page}:${JSON.stringify(region)}`}>
        {areaFields.map(([key, title]) => <label key={key}>{title} %<input name={key} type="number" min="0" max="100" step="any"
          defaultValue={region ? String(Number((region[key] * 100).toFixed(3))) : ''} required /></label>)}
      </div>
      <button className="secondary" type="submit">Add keyed proposal</button>
    </form>
  </details>;
}

function ReportEvidence({ setup }: { setup: Setup }) {
  const report = setup.report!;
  const [page, setPage] = useState(1);
  const [region, setRegion] = useState<Region | null>(null);
  const [selected, setSelected] = useState('');
  const confirmedCount = useRef<HTMLSpanElement>(null);
  const confirmed = new Set(setup.confirmed.map((item) => item.id));
  const pending = setup.proposals.filter((item) => !confirmed.has(item.id));
  const locate = (line: ControlProposal) => { setPage(line.page); setRegion(line.region); setSelected(line.id); };
  const manualRegion = (area: Region) => { setRegion(area); setSelected(''); };

  return <section className="card evidence-card">
    <header className="card-title"><div><h3>Read the printed evidence</h3><p className="filename">{report.name}</p></div>
      <span ref={confirmedCount} tabIndex={-1} className="tag" role="status">{setup.confirmed.length} / {setup.proposals.length} confirmed</span>
    </header>
    <p className="muted">Use the page to verify each proposed or keyed value.</p>
    {report.notice && <p className="alert">{report.notice}</p>}
    <div className="evidence-grid">
      <div>
        <nav className="page-picker" aria-label="Report pages">
          <button className="quiet" disabled={page <= 1} onClick={() => { setPage(page - 1); setRegion(null); setSelected(''); }}>Previous page</button>
          <span>Page {page} / {report.pageCount}</span>
          <button className="quiet" disabled={page >= report.pageCount} onClick={() => { setPage(page + 1); setRegion(null); setSelected(''); }}>Next page</button>
        </nav>
        <ReportView report={report} page={page} region={region} selectRegion={manualRegion} />
        <KeyedLine setup={setup} page={page} region={region} setRegion={manualRegion} />
      </div>
      <div className="transcription">
        <label>Reviewer for control lines<input value={setup.actor} maxLength={100} onChange={(event) => setup.setActor(event.target.value)} /></label>
        {!setup.proposals.length ? <p className="muted">No lines were proposed. Select a region and key the total or a loan line.</p> :
          <div className="control-list">
            <table><caption>Proposed control lines</caption>
              <thead><tr><th>Report value</th><th>Confirmed</th><th scope="col">Actions</th></tr></thead>
              <tbody>{setup.proposals.map((line) => {
                const label = line.kind === 'total' ? `Total ${line.total}` : line.loanId;
                return <tr key={line.id} className={line.id === selected ? 'selected' : ''}>
                  <td><button type="button" className="line-link" onClick={() => locate(line)} aria-pressed={line.id === selected}>{label}</button>
                    <span className="line-meta">{line.kind === 'loan' ? `${line.item} · ${line.issueDate}` : 'Loans outstanding'} · p{line.page} · {line.method === 'keyed' ? 'Keyed' : 'Text layer'}</span></td>
                  <td><input type="checkbox" aria-label={`Confirm ${label}`} checked={confirmed.has(line.id)} disabled={!confirmed.has(line.id) && !setup.actor.trim()}
                    onChange={(event) => { locate(line); if (event.target.checked) setup.confirmProposals([line]); else setup.unconfirm(line.id); }} /></td>
                  <td><button className="quiet" aria-label={`Omit ${label}`} onClick={() => {
                    setup.omitProposal(line.id);
                    if (selected === line.id) { setRegion(null); setSelected(''); }
                  }}>Omit</button></td>
                </tr>;
              })}</tbody>
            </table>
          </div>}
        {pending.length > 0 && <details className="bulk-confirm"><summary>Confirm reviewed lines together</summary>
          <p>Use this after checking every remaining line against its page.</p>
          <button className="secondary" disabled={!setup.actor.trim()} onClick={() => {
            setup.confirmProposals(pending);
            confirmedCount.current?.focus();
          }}>Confirm all {pending.length} pending lines</button>
        </details>}
      </div>
    </div>
  </section>;
}

export function ReportPanel({ setup }: { setup: Setup }) {
  return <>
    <div className="section-heading"><div><h2>Review the control report</h2><p>Confirm what the old system printed and the dates this case will use.</p></div>
      <label className="file-label">{setup.report ? 'Replace report' : 'Attach report'}<input type="file" aria-label="Attach report in review" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
        onChange={(event) => { const file = event.target.files?.[0]; if (file) void setup.attachReport(file); event.target.value = ''; }} /></label>
    </div>
    <ScopePanel setup={setup} />
    <label className="check source-only"><input type="checkbox" checked={setup.sourceOnly}
      onChange={(event) => setup.markSourceOnly(event.target.checked)} />Prepare a source-only case</label>
    {setup.reportBusy && <p role="status">Opening report…</p>}
    {!setup.sourceOnly && setup.report && <ReportEvidence key={setup.report.sourceSha256} setup={setup} />}
    {!setup.sourceOnly && !setup.report && !setup.reportBusy && <p className="card empty-copy">Attach a PDF or scan to transcribe its control evidence.</p>}
  </>;
}

