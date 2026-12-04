import { ReviewPanes, useReviewPanes } from './review-panes.tsx';
import { VerificationPreview } from './verification-preview.tsx';
import { makeRelease } from '../../export/bundle.ts';
import type { Manifest } from '../../export/manifest.ts';
import type { KeyboardEvent } from 'react';
import { RevisionConflict } from '../../persistence/autosave.ts';
import { makeCase } from '../../persistence/case-file.ts';
import type { CaseDocument, SourceInventory } from '../../persistence/case-file.ts';
import type { LocalReport } from '../../evidence/report.ts';
import { sourceInventory } from '../release/source-inventory.ts';
import { useAutosave } from '../release/use-autosave.ts';
import { CaseRelease } from '../release/release-panel.tsx';
import { EvidenceDiff } from './evidence-diff.tsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { appendDecision, appendEvidence, appendPolicy } from '../../domain/review-actions.ts';
import type { DecisionDraft } from '../../domain/review-actions.ts';
import { createReviewBase } from '../../domain/review-base.ts';
import { reconcile } from '../../domain/reconcile.ts';
import type { ReviewRun } from '../../domain/reconcile.ts';
import { inScope, issueIdentity, overrideSeed } from '../../domain/review-rules.ts';
import { canOverrideRow } from '../../domain/reconcile.ts';
import { emptyJournal } from '../../domain/review-types.ts';
import type { EvidenceDraft, Issue, Journal, ReviewBase, RowKey } from '../../domain/review-types.ts';
import type { Setup } from '../setup/use-setup.ts';
import { IndependentEntry } from '../evidence/independent-entry.tsx';
import { DecisionForm } from './decision-form.tsx';
import { IssueEvidence, relevantLines, RowCard, rowLabel } from './issue-evidence.tsx';

const names: Record<Issue['code'], string> = {
  DUPLICATE_LOAN_ID: 'Duplicate loan ID', ITEM_ALIAS: 'Item alias', ORPHAN_LOAN: 'Orphan loan', DELETED_ROW: 'Deleted row',
  DATE_IMPLAUSIBLE: 'Implausible dates', VALUE_UNKNOWN: 'Unknown source value', POLICY_SENSITIVE: 'Date policy needs review',
  MEMO_PAIRING_UNVERIFIED: 'Memo pairing unverified', ROW_BEYOND_DECLARED_COUNT: 'Beyond header count', NOT_ON_REPORT: 'Missing from report',
  REPORT_LINE_UNMATCHED: 'Unmatched report line', ATTRIBUTE_MISMATCH: 'Printed attributes differ', AGGREGATE_MISMATCH: 'Totals differ',
  SCOPE_INCOMPARABLE: 'Report scope differs', POST_CONTROL_MOVEMENT: 'Post-control movement', ROW_OVERRIDE: 'Row override',
};
const status: Record<Issue['state'], string> = { open: '○ Open', held: '◆ Held', stale: '△ Stale', resolved: '✓ Resolved', info: '· Information', retired: '· Retired' };
const active = (issue: Issue) => issue.state === 'open' || issue.state === 'held' || issue.state === 'stale';
const number = (value: number | null) => value === null ? '—' : value.toLocaleString('en-US');
const message = (error: unknown) => error instanceof Error ? error.message : 'The review could not be updated.';

export function ReviewBoard({ setup, visible, active }: { setup: Setup; visible: boolean; active: boolean }) {
  const [caseId] = useState(() => crypto.randomUUID());
  const [base, setBase] = useState<ReviewBase>();
  const [sourceError, setSourceError] = useState('');
  const { prepared } = setup;
  const catalogue = setup.slots.catalogue.result?.adapter;
  const loans = setup.slots.loans.result?.adapter;
  const inventory = useMemo(() => sourceInventory(setup), [prepared, setup.slots, setup.report]);

  useEffect(() => {
    let current = true;
    setBase(undefined);
    setSourceError('');
    if (prepared && catalogue && loans) void createReviewBase(prepared, [catalogue, loans]).then((value) => {
      if (current) setBase(value);
    }).catch((error) => { if (current) setSourceError(message(error)); });
    return () => { current = false; };
  }, [prepared, catalogue, loans]);

  return <>
    {visible && sourceError && <p className="alert" role="alert">{sourceError}</p>}
    {visible && !prepared && <p className="alert">Prepare the current sources and confirmed control evidence to review this case.</p>}
    <ReviewSession caseId={caseId} base={base?.prepared === prepared ? base : undefined} inventory={inventory}
      visible={visible && !!prepared && !sourceError} active={active && !!prepared}
      actor={setup.actor} setActor={setup.setActor} report={setup.report} />
  </>;
}

interface SessionState { base: ReviewBase; run: ReviewRun; doc: CaseDocument }
export function ReviewSession({ caseId, base, inventory, initial, stored = false, visible, active, actor, setActor, report }: {
  caseId: string; base?: ReviewBase; inventory?: SourceInventory; initial?: CaseDocument; stored?: boolean;
  visible: boolean; active: boolean; actor: string; setActor: (actor: string) => void; report: LocalReport | null;
}) {
  const [value, setValue] = useState<SessionState>();
  const [sheet, setSheet] = useState<{ run: ReviewRun; manifest: Manifest }>();
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState('');
  const sheetOpener = useRef<HTMLElement | null>(null);
  const [failure, setFailure] = useState('');
  const state = useRef<SessionState | undefined>(undefined);
  const revision = useRef<CaseDocument | undefined>(initial);
  const writing = useRef(false);
  const current = useRef(base);
  current.current = base;
  const vault = useAutosave(caseId, active, stored, initial?.caseId === caseId ? initial : undefined);

  useEffect(() => {
    let live = true;
    if (base && inventory && state.current?.base !== base && !vault.locking) {
      setFailure('');
      const journal = revision.current?.journal ?? emptyJournal();
      void (async () => {
        const run = await reconcile(base, journal);
        const doc = await makeCase(base, journal, inventory, caseId, revision.current);
        if (!live || current.current !== base) return;
        if (active && !vault.readOnly && doc !== revision.current) {
          try { await vault.persist(doc); }
          catch (error) { if (!(error instanceof RevisionConflict)) throw error; }
        }
        if (!live || current.current !== base) return;
        revision.current = doc;
        state.current = { base, run, doc };
        setValue(state.current);
      })().catch((error) => { if (live) setFailure(message(error)); });
    }
    return () => { live = false; };
  }, [base, inventory, active, vault.locking]);

  if (!visible) return null;
  if (failure) return <p className="alert" role="alert">{failure}</p>;
  if (!base || !value || value.base !== base) return <p role="status">Building review from confirmed sources…</p>;
  const { doc, run } = value;
  return <>
    <ReviewView base={base} run={run} journal={doc.journal} actor={actor} setActor={setActor} report={report}
      printing={printing} printError={printError} printSheet={async () => {
        sheetOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setPrinting(true);
        setPrintError('');
        try {
          const release = await makeRelease(doc, run);
          if (current.current === base && revision.current === doc) setSheet({ run, manifest: release.manifest });
        } catch (error) { setPrintError(message(error)); }
        finally { setPrinting(false); }
      }}
      readOnly={vault.readOnly} readOnlyReason={vault.error} locking={vault.locking} commit={async (from, head, next) => {
        if (!inventory || writing.current || vault.readOnly || vault.locking || from !== current.current
          || head !== revision.current?.journal) return false;
        writing.current = true;
        try {
          const nextRun = await reconcile(from, next);
          const nextDoc = await makeCase(from, next, inventory, caseId, revision.current);
          if (from !== current.current || head !== revision.current?.journal) return false;
          await vault.persist(nextDoc);
          revision.current = nextDoc;
          if (from !== current.current) return false;
          state.current = { base: from, run: nextRun, doc: nextDoc };
          setValue(state.current);
          return true;
        } finally { writing.current = false; }
      }} />
    <CaseRelease doc={doc} run={run} vault={vault} disabled={!active} />
    {sheet && <VerificationPreview run={sheet.run} manifest={sheet.manifest} close={() => { setSheet(undefined); requestAnimationFrame(() => sheetOpener.current?.focus()); }} />}
  </>;
}
function ReviewView({ base, run, journal, actor, setActor, report, readOnly, readOnlyReason, locking, commit, printSheet, printing, printError }: {
  base: ReviewBase; run: ReviewRun; journal: Journal; actor: string; setActor: (actor: string) => void;
  report: LocalReport | null; readOnly: boolean; readOnlyReason: string; locking: boolean; printSheet: () => void; printing: boolean; printError: string;
  commit: (base: ReviewBase, old: Journal, next: Journal) => Promise<boolean>;
}) {
  const [filter, setFilter] = useState('active');
  const panes = useReviewPanes();
  const [shortcuts, setShortcuts] = useState(true);
  const issueList = useRef<HTMLElement>(null);
  const record = useRef<HTMLElement>(null);
  const commitButton = useRef<HTMLButtonElement>(null);
  const keyboardHelp = useRef<HTMLDetailsElement>(null);
  const [focusRequest, setFocusRequest] = useState<'record' | 'issues'>();
  const [selected, setSelected] = useState('');
  const [override, setOverride] = useState<Issue>();
  const [registerKey, setRegisterKey] = useState<RowKey>();
  const [preview, setPreview] = useState<{ run: ReviewRun; journal: Journal; head: Journal; basis: ReviewBase }>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [busy, setBusy] = useState(false);
  const sorted = [...run.issues].sort((a, b) => Number(active(b) && b.code === 'ORPHAN_LOAN') - Number(active(a) && a.code === 'ORPHAN_LOAN')
    || Number(active(b)) - Number(active(a)));
  const filtered = sorted.filter((item) => filter === 'all' || (filter === 'active' ? active(item) : item.state === filter));
  const issue = filtered.find(({ key }) => key === selected) ?? (override?.key === selected ? override : filtered[0]);
  const lines = issue ? relevantLines(base, issue) : [];
  const rows = new Map(run.rows.map((row) => [row.key, row]));
  const inspected = issue ? [...new Set([...issue.rows, ...(issue.candidate ? [issue.candidate] : [])])].flatMap((key) => {
    const row = rows.get(key);
    return row ? [row] : [];
  }) : [];
  const previewPanel = useRef<HTMLElement>(null);
  const previewOpener = useRef<HTMLElement | null>(null);
  useEffect(() => { if (preview || error) previewPanel.current?.focus(); }, [preview, error]);
  useEffect(() => {
    if (focusRequest === 'record') record.current?.querySelector<HTMLElement>('h2')?.focus();
    if (focusRequest === 'issues') {
      (issueList.current?.querySelector<HTMLElement>('[aria-pressed="true"]') ??
        issueList.current?.querySelector<HTMLElement>('select'))?.focus();
    }
    if (focusRequest) setFocusRequest(undefined);
  }, [focusRequest, panes.pane, issue?.key]);

  const validate = () => { setError(''); setNotice(''); setAnnouncement(''); setPreview(undefined); };
  async function previewChange(change: () => Promise<Journal>) {
    previewOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    validate();
    setBusy(true);
    try {
      const next = await change();
      setPreview({ run: await reconcile(base, next), journal: next, head: journal, basis: base });
    } catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  }
  async function evidence(draft: EvidenceDraft) {
    validate();
    setBusy(true);
    try {
      const next = await appendEvidence(base, journal, run, draft);
      if (!await commit(base, journal, next)) throw new Error('The review changed. Enter the evidence again on the current basis.');
      setNotice('Independent evidence recorded.');
      setAnnouncement('Independent evidence recorded.');
    } catch (error) { setError(message(error)); }
    finally { setBusy(false); }
  }
  async function startOverride(key: RowKey) {
    const row = base.rowIndex.get(key);
    if (!row || !canOverrideRow(base, run, key)) return;
    const seed = overrideSeed(row);
    const next = { ...seed, key: await issueIdentity(seed), state: 'open' as const };
    if (run.issues.some(({ key }) => key === next.key)) setFilter('all');
    setOverride(next);
    panes.setPane('record');
    setFocusRequest('record');
    setSelected(next.key);
    validate();
  }
  function previewDecision(draft: DecisionDraft) {
    return previewChange(() => appendDecision(base, journal, run, draft));
  }

  function chooseIssue(key: string, inspect: boolean) {
    setSelected(key);
    validate();
    if (inspect) {
      panes.setPane('record');
      setFocusRequest('record');
    }
  }

  function handleKeys(event: KeyboardEvent<HTMLElement>) {
    if (!shortcuts || event.defaultPrevented || event.altKey || event.metaKey || event.nativeEvent.isComposing) return;
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const key = event.key.toLowerCase();
    if (event.ctrlKey) {
      if (key === 'enter' && commitButton.current && !commitButton.current.disabled) {
        event.preventDefault();
        commitButton.current.click();
      }
      return;
    }
    if (key === 'j' || key === 'k') {
      const index = filtered.findIndex((item) => item.key === issue?.key);
      const next = filtered[Math.max(0, Math.min(index + (key === 'j' ? 1 : -1), filtered.length - 1))];
      if (next) {
        event.preventDefault();
        chooseIssue(next.key, false);
        if (issueList.current?.contains(target)) setFocusRequest('issues');
      }
    } else if (key === '/') {
      event.preventDefault();
      panes.setPane('issues');
      requestAnimationFrame(() => issueList.current?.querySelector('select')?.focus());
    } else if (key === '?') {
      event.preventDefault();
      if (keyboardHelp.current) {
        keyboardHelp.current.open = true;
        keyboardHelp.current.querySelector('summary')?.focus();
      }
    } else if (key === 'escape' && record.current?.contains(target)) {
      const raw = record.current.querySelector<HTMLDetailsElement>('details.raw-row[open]');
      if (raw) raw.open = false;
      panes.setPane('issues');
      setFocusRequest('issues');
    } else if (key === 'e') {
      event.preventDefault();
      panes.setPane('record');
      requestAnimationFrame(() => {
        const raw = record.current?.querySelector<HTMLDetailsElement>('details.raw-row');
        if (raw) {
          raw.open = !raw.open;
          raw.querySelector('summary')?.focus();
        }
      });
    } else if (!readOnly && !locking && /^[1-4]$/u.test(key)) {
      panes.setPane('record');
      requestAnimationFrame(() => {
        const outcome = record.current?.querySelector<HTMLSelectElement>('.decision-outcome');
        if (!outcome || Number(key) > outcome.options.length) return;
        outcome.selectedIndex = Number(key) - 1;
        outcome.dispatchEvent(new Event('change', { bubbles: true }));
        outcome.focus();
      });
    } else if (key === 'p' && record.current?.contains(target)) {
      const button = record.current.querySelector<HTMLButtonElement>('form button[type=submit]');
      if (button && !button.disabled) { event.preventDefault(); button.click(); }
    }
  }

  return <div className="review">
    <p className="sr-only" role="status" aria-atomic="true">{announcement}</p>
    <Summary run={run} base={base} printSheet={printSheet} printing={printing} inspectHold={(key) => {
      if (!filtered.some((entry) => entry.key === key)) setFilter('all');
      chooseIssue(key, true);
    }} />
    {printError && <p className="alert" role="alert">{printError}</p>}
    <div className="review-toolbar">
      <label>Reviewer<input value={actor} maxLength={100} onChange={(event) => setActor(event.target.value)} /></label>
      <div className="review-trail">{journal.decisions.length} recorded decision{journal.decisions.length === 1 ? '' : 's'}
        {' · '}{run.carried} carried · {run.issues.filter(({ state }) => state === 'stale').length} stale · {run.issues.filter(({ state }) => state === 'retired').length} retired</div>
    </div>
    {!actor.trim() && <p className="muted">Enter a reviewer name to record decisions and evidence.</p>}
    {run.issues.some(({ state }) => state === 'stale') && <p className="alert" role="status">△ Evidence changed. Review each stale decision and its recorded and current inputs.</p>}
    <details className="review-shortcuts" ref={keyboardHelp}>
      <summary>Keyboard shortcuts</summary>
      <label className="citation"><input type="checkbox" checked={shortcuts} onChange={(event) => setShortcuts(event.target.checked)} /> Enable review shortcuts</label>
      <p>In Issues or Record, use <kbd>J</kbd>/<kbd>K</kbd> to move, <kbd>Enter</kbd> to inspect, <kbd>E</kbd> for source bytes,
      <kbd>1</kbd>–<kbd>4</kbd> for a decision option, <kbd>P</kbd> to preview, <kbd>Ctrl</kbd>+<kbd>Enter</kbd> to commit,
      <kbd>Esc</kbd> to return, <kbd>/</kbd> to filter, and <kbd>?</kbd> for this list.</p>
    </details>
    <ReviewPanes {...panes} issues={
      <aside ref={issueList} className="card issue-list" aria-label="Review issues" onKeyDown={handleKeys}>
        <h2>Issues <span className="muted">({filtered.length})</span></h2>
        <label>Show<select value={filter} onChange={(event) => { validate(); setFilter(event.target.value); }}>
          <option value="active">Needs attention</option><option value="all">All issues</option><option value="held">Held</option>
          <option value="resolved">Resolved</option><option value="stale">Stale</option><option value="info">Information</option>
        </select></label>
        <ul>{filtered.map((item) => <li key={item.key}><button type="button" aria-pressed={issue?.key === item.key}
          onClick={() => chooseIssue(item.key, panes.mobile)} onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); chooseIssue(item.key, true); }
        }}>
          <span className="issue-subject">{item.subject}</span><strong>{names[item.code]}</strong>
          <small className={'issue-state ' + item.state}>{status[item.state]}</small>
        </button></li>)}</ul>
        {!filtered.length && <p className="muted">No issues in this view.</p>}
      </aside>} record={
      <section ref={record} className="card review-record" aria-label="Record inspection" onKeyDown={handleKeys}>
        {readOnly && <p className="alert" role="status">This tab is read-only. {readOnlyReason
          ? 'Open the latest browser copy or a separate case to edit.'
          : 'Another tab holds this case. Close it and reopen this case, or open a separate copy.'}</p>}
        {issue ? <>
          <div className="card-title"><div><p className="issue-subject">{issue.subject}</p><h2 tabIndex={-1}>{names[issue.code]}</h2></div>
            <span className={'tag issue-state ' + issue.state}>{status[issue.state]}</span></div>
          <p className="muted">{issue.description}</p>
          {issue.decision && <div className="prior-decision">
            <strong>{issue.decision.actor} · {issue.decision.recordedAt.slice(0, 10)}</strong>
            <p>{issue.decision.rationale}</p>{issue.decision.nextAction && <p><strong>{issue.state === 'held' ? 'Next action' : 'Previous next action'}</strong> · {issue.decision.nextAction}</p>}
            {issue.state === 'stale' && <EvidenceDiff recorded={issue.decision.dependencySnapshot} current={issue.currentDependencySnapshot} />}
          </div>}
          <div className="record-stack">{inspected.map((row) => <RowCard key={row.key} row={row} />)}</div>
          <DecisionForm key={issue.key + issue.state + (issue.decision?.id ?? '')} base={base} issue={issue} lines={lines}
            evidence={journal.evidence} actor={actor} allowSubmit={!readOnly && !locking && !busy && !!actor.trim()} preview={previewDecision} />
        </> : <><h2 tabIndex={-1}>Record inspection</h2><p className="muted">Select an issue or open a physical row from the register.</p></>}
      </section>} source={<div className="source-evidence-stack">
        <IssueEvidence key={issue?.key} lines={lines} report={report} />
        {panes.mobile && <div className="record-stack">{inspected.map((row) => <RowCard key={row.key} row={row} />)}</div>}
      </div>} />
    {(error || preview || notice) && <section ref={previewPanel} onKeyDown={handleKeys} tabIndex={-1} className="review-result card" aria-label="Decision preview and status">
      {error && <p className="alert" role="alert">{error}</p>}
      {notice && <p className="ok">{notice}</p>}
      {preview && <div className="preview-result">
        <div><h3>Decision preview</h3>
          <p>Accepted {run.loans.accepted} → {preview.run.loans.accepted} · Historical {run.loans.historical} → {preview.run.loans.historical}
            {' · '}Excluded {run.loans.excluded} → {preview.run.loans.excluded} · Held {run.loans.held} → {preview.run.loans.held}</p>
          <p>Catalogue accepted {preview.run.catalogue.accepted} · Excluded {preview.run.catalogue.excluded} · Held {preview.run.catalogue.held}</p>
          <strong>{preview.run.label}</strong>
        </div>
        <div className="actions"><button type="button" className="secondary" onClick={() => { setPreview(undefined); requestAnimationFrame(() => previewOpener.current?.focus()); }}>Cancel preview</button>
          <button ref={commitButton} type="button" className="primary" disabled={readOnly || locking || busy} onClick={async () => {
            setBusy(true);
            try {
              if (await commit(preview.basis, preview.head, preview.journal)) {
                setNotice('Decision committed.');
                setAnnouncement('Decision committed. ' + preview.run.loans.accepted + ' accepted loans. ' + preview.run.loans.held + ' held.');
                const following = preview.run.issues.find((item) => item.key !== issue?.key && (item.state === 'open' || item.state === 'stale'));
                setFilter('active');
                if (following) setSelected(following.key);
                panes.setPane('issues');
                setFocusRequest('issues');
              }
              else setError('The review basis or decision history changed. Preview again before committing.');
              setPreview(undefined);
            } catch (error) { setError(message(error)); }
            finally { setBusy(false); }
          }}>Commit decision</button></div>
      </div>}
    </section>}
    <IndependentEntry actor={actor} evidence={journal.evidence} submit={(draft) => void evidence(draft)} busy={readOnly || locking || busy || !actor.trim()} />
    <details className="review-drawer">
      <summary>Exclusion policy</summary>
      <p>Exclude unreviewed deletion-flagged catalogue items with no reference in the physical loan table. Existing decisions stay in place.</p>
      <form className="review-form" onSubmit={(event) => {
        event.preventDefault();
        const rationale = String(new FormData(event.currentTarget).get('policyRationale'));
        void previewChange(() => appendPolicy(base, journal, run, { actor: actor, rationale }));
      }}>
        <label>Policy rationale<input name="policyRationale" required maxLength={1000} /></label>
        <button className="secondary" disabled={readOnly || locking || busy || !actor.trim()}>Preview exclusion policy</button>
      </form>
    </details>
    <details className="review-drawer">
      <summary>Physical row register <span className="muted">({run.rows.length})</span></summary>
      <label>Physical row<select value={registerKey || ''} onChange={(event) => setRegisterKey(event.target.value as RowKey)}>
        <option value="">Select a row</option>
        {run.rows.map((row) => <option key={row.key} value={row.key}>{rowLabel(row.key)} · {row.id || 'Unknown ID'} · {row.disposition}</option>)}
      </select></label>
      {registerKey && rows.has(registerKey) && <><RowCard row={rows.get(registerKey)!} />
        <button type="button" className="secondary" disabled={readOnly || locking || !canOverrideRow(base, run, registerKey)}
          onClick={() => void startOverride(registerKey)}>Override row disposition</button></>}
    </details>
    <details className="review-drawer">
      <summary>Verification sample <span className="muted">({run.sample.length})</span></summary>
      <ul className="evidence-index">{run.sample.map((key) => <li key={key}><strong>{rowLabel(key)} · {rows.get(key)?.id}</strong>
        {' · '}{rows.get(key)?.disposition.replaceAll('-', ' ')}</li>)}</ul>
    </details>
    {!!journal.decisions.length && <details className="review-drawer">
      <summary>Decision history <span className="muted">({journal.decisions.length})</span></summary>
      <ol className="evidence-index">{journal.decisions.map((decision) => <li key={decision.id}><strong>{decision.subject} · {names[decision.code]}</strong>
        <br />{decision.actor} · {decision.recordedAt}<br />{decision.rationale}</li>)}</ol>
    </details>}
  </div>;
}

function Summary({ run, base, printSheet, printing, inspectHold }: { run: ReviewRun; base: ReviewBase; printSheet: () => void; printing: boolean; inspectHold: (key: string) => void }) {
  const scope = base.prepared.scope;
  const agreed = run.control.state === 'matched' && run.control.reportCount === run.control.count;
  const heldIssue = run.issues.find((item) => item.code === 'ORPHAN_LOAN' && item.state !== 'retired'
    && item.rows.some((key) => run.rows.some((row) => row.key === key && row.disposition === 'held')));
  const heldItem = heldIssue?.rows.length ? base.rowIndex.get(heldIssue.rows[0])?.item : undefined;
  const omittedWithDeletedItem = heldIssue && heldItem && run.control.level === 'row-keyed'
    && !base.lines.some((line) => line.kind === 'loan' && line.loanId === heldIssue.subject)
    && base.rows.some((row) => row.role === 'catalogue' && row.item === heldItem && row.deleted === true && inScope(base, row));
  const print = <button type="button" className="secondary" disabled={printing} onClick={printSheet}>Print verification sheet</button>;
  return <section className="review-summary" aria-label="Reconciliation summary">
    <div className="summary-top"><div><h2>Reconciliation</h2><p>Branch {scope.branch} · Control {scope.controlDate} · Cutover {scope.cutoverDate}</p></div>
      <strong className={'review-label ' + (run.label === 'Reviewed and reconciled' ? 'clear' : '')}>{run.label}</strong></div>
    <dl className="control-strip">
      <div><dt>Printed control</dt><dd>{number(run.control.reportCount)}</dd></div>
      <div><dt>Accepted at control</dt><dd>{number(run.control.count)}</dd></div>
      <div><dt>Held loans</dt><dd>{number(run.loans.held)}</dd></div>
      <div><dt>Possible control total</dt><dd>{run.control.possible[0] === run.control.possible[1] ? number(run.control.possible[0]) : run.control.possible.join('–')}</dd></div>
    </dl>
    <div className="summary-status">
      <span className={'tag ' + (run.control.state === 'matched' && !run.loans.held && !run.catalogue.held ? 'good' : 'caution')}>
        {agreed && run.loans.held ? '◆ Totals agree · ' + run.loans.held + ' loan' + (run.loans.held === 1 ? '' : 's') + ' still held'
          : run.control.state === 'matched' ? '✓ Control matched' : run.control.state === 'explained' ? '✓ Differences explained'
            : '△ ' + (run.control.state === 'not-provided' ? 'No control report' : run.control.state === 'incomparable' ? 'Scope incomparable' : 'Control differs')}
      </span>
      {run.control.level === 'row-keyed' && <span className={run.control.state === 'matched' ? 'ok' : 'muted'}>
        {run.control.state === 'matched' && '✓ '}Report rows matched {run.control.matchedOrdinals.length} of {base.lines.filter(({ kind }) => kind === 'loan').length}
        {!!run.control.pending.length && ' · ' + run.control.pending.length + ' pending'}</span>}
      {!(agreed && heldIssue) && print}
    </div>
    {agreed && heldIssue && <div className="hold-hero">
      <div><strong>{run.control.count} = {run.control.reportCount} · {run.loans.held} held</strong>
        <p><b>{heldIssue.subject}</b>{heldItem && ' · ' + heldItem} remains held.
          {' '}{heldIssue.state === 'stale' ? 'Recheck the changed evidence before following up.'
            : heldIssue.decision?.nextAction || (heldItem ? 'Next action · Shelf check ' + heldItem + '.' : 'Confirm the tool location.')}</p>
        {omittedWithDeletedItem && <p>The printed report omits this loan. Its catalogue match is marked deleted, so the matching total leaves the tool’s location unresolved.</p>}</div>
      <div className="hold-actions">
        <button type="button" className="secondary" onClick={() => inspectHold(heldIssue.key)}>Inspect {heldIssue.subject}</button>
        {print}
      </div>
    </div>}
    <div className="register-counts"><span><strong>Loans at cutover</strong> · {run.loans.accepted} accepted · {run.loans.historical} historical · {run.loans.excluded} excluded · {run.loans.held} held</span>
      <span><strong>Catalogue</strong> · {run.catalogue.accepted} accepted · {run.catalogue.excluded} excluded · {run.catalogue.held} held</span></div>
    {(scope.controlDate !== scope.cutoverDate || run.rollForward.closedByEvidence.length > 0) && <details className="roll-forward">
      <summary>Roll-forward · {run.rollForward.opening} + {run.rollForward.issued.length} − {run.rollForward.returned.length}{run.rollForward.closedByEvidence.length > 0 && ' − ' + run.rollForward.closedByEvidence.length + ' administrative'} = {run.rollForward.closing}</summary>
      <p>Issued {run.rollForward.issued.map(rowLabel).join(', ') || 'none'} · Returned {run.rollForward.returned.map(rowLabel).join(', ') || 'none'}</p>
      {run.rollForward.closedByEvidence.length > 0 && <p>Closed by evidence {run.rollForward.closedByEvidence.map(rowLabel).join(', ')}</p>}
    </details>}
    {!!run.limits.length && <ul className="review-limits">{run.limits.map((limit) => <li key={limit}>{limit}</li>)}</ul>}
  </section>;
}









