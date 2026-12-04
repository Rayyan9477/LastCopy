import { ReviewedDemo } from './review/reviewed-demo.tsx';
import { reviewedDemoAvailable } from '../demo/reviewed-case.ts';
import { ProofPage } from './proof/proof-page.tsx';
import { OpenWorkspace } from './release/open-workspace.tsx';
import { VerifyWorkspace } from './verify/verify-workspace.tsx';
import { ReviewBoard } from './review/review-board.tsx';
import { useEffect, useRef, useState } from 'react';
import { Sources } from './setup/sources.tsx';
import { MappingPanel } from './setup/mapping-panel.tsx';
import { ReportPanel } from './setup/report-panel.tsx';
import { useSetup } from './setup/use-setup.ts';
import type { SavedMappings, Stage } from './setup/use-setup.ts';

const stages = [
  ['sources', 'Archive sources', 'Read tables and memos'],
  ['mapping', 'Field mapping', 'Review decoded values'],
  ['report', 'Control report', 'Confirm evidence and dates'],
  ['review', 'Reconciliation', 'Review loans and holds'],
] as const;

function CaseWorkspace({ demo, saved, active, openReviewed }: {
  demo: boolean; saved: SavedMappings; active: boolean; openReviewed?: () => void;
}) {
  const setup = useSetup(demo, saved);
  const mappingAvailable = Boolean(setup.slots.catalogue.result && setup.slots.loans.result);
  const tables = [setup.slots.catalogue.result, setup.slots.loans.result].filter(Boolean).length;
  const heading = useRef<HTMLHeadingElement>(null);
  const prior = useRef<{ stage: Stage; active: boolean }>({ stage: setup.stage, active });
  useEffect(() => {
    if (active && (demo || !prior.current.active || prior.current.stage !== setup.stage)) heading.current?.focus();
    prior.current = { stage: setup.stage, active };
  }, [setup.stage, active]);
  function navigate(next: Stage) {
    setup.setStage(next);
  }
  return <div className={setup.stage === 'review' ? 'workspace workspace-review' : 'workspace'}>
    <aside className="rail" aria-label="Case setup stages">
      <nav aria-label="Case setup">
        {stages.map(([stage, name, description], index) => <button key={stage} type="button"
          aria-current={setup.stage === stage ? 'step' : undefined}
          disabled={(stage === 'mapping' && !mappingAvailable) || (stage === 'review' && !setup.prepared)} onClick={() => navigate(stage)}>
          <span className="step-index">{index + 1}</span><span><strong>{name}</strong><small>{description}</small></span>
        </button>)}
      </nav>
      <dl className="rail-counts"><div><dt>Tables read</dt><dd>{tables} of 2</dd></div>
        <div><dt>Control lines confirmed</dt><dd>{setup.confirmed.length}</dd></div></dl>
    </aside>
    <main className="workspace-content" tabIndex={-1}>
      <header className="case-heading">
        <div><h1 ref={heading} tabIndex={-1}>{demo ? 'Cedar Street Tool Library' : 'Local archive case'}</h1>
          <p>{setup.stage === 'review' ? 'Decide which records can migrate and document every hold.' : 'Prepare the archive and its printed evidence for reconciliation.'}</p></div>
        {demo && <span className="tag demo-tag">Synthetic demo</span>}
      </header>
      {setup.error && <p role="alert" className="alert">{setup.error}</p>}
      {setup.stage === 'sources' && openReviewed && <section className="card reviewed-entry" aria-label="Cedar Street example">
        <div><h2>Explore a reviewed archive</h2><p>See what Cedar Street can migrate and what still needs a shelf check.</p></div>
        <button type="button" className="primary" onClick={openReviewed}>Open reviewed Cedar Street</button>
      </section>}
      {setup.stage === 'sources' && <Sources setup={setup} />}
      {setup.stage === 'mapping' && <MappingPanel setup={setup} />}
      {setup.stage === 'report' && <ReportPanel setup={setup} />}
      <ReviewBoard setup={setup} visible={setup.stage === 'review'} active={active} />
      <section className="completion" aria-label="Comparison readiness" hidden={setup.stage === 'review'}>
        <div aria-live="polite">
          <strong>{setup.prepared ? 'Case prepared' : setup.readiness.ready ? 'Ready to prepare' : 'Comparison locked'}</strong>
          {setup.prepared ? <p>{setup.prepared.control.kind === 'source-only' ? 'Source-only case' : `${setup.prepared.control.confirmed.length} confirmed control ${setup.prepared.control.confirmed.length === 1 ? 'line' : 'lines'}`}.
            {' '}{setup.prepared.scope.branch} · {setup.prepared.scope.controlDate} control · {setup.prepared.scope.cutoverDate} cutover.
            {setup.prepared.scopeComparison === 'different' && ' Printed scope differs.'}</p>
            : <p>{setup.readiness.reasons[0] ?? 'The inputs can now be handed to reconciliation.'}</p>}
        </div>
        <button className="primary" disabled={!setup.readiness.ready || Boolean(setup.prepared)} onClick={setup.prepare}>Prepare comparison</button>
      </section>
    </main>
  </div>;
}

export function App() {
  const [mode, setMode] = useState<'local' | 'demo' | 'reviewed' | 'open' | 'verify' | 'proof'>(() =>
    new URLSearchParams(window.location.search).get('demo') === 'reviewed' ? 'reviewed' : 'local');
  const [demoRun, setDemoRun] = useState(0);
  const localMappings = useRef<SavedMappings>(new Map());
  const demoMappings = useRef<SavedMappings>(new Map());

  useEffect(() => {
    if (mode !== 'open' && mode !== 'verify' && mode !== 'proof' && mode !== 'reviewed') return;
    const heading = document.querySelector<HTMLElement>('#workbench .standalone h1');
    if (heading) { heading.tabIndex = -1; heading.focus(); }
  }, [mode]);

  function openDemo() {
    if (demoRun === 0) setDemoRun(1);
    setMode('demo');
  }
  function startFreshDemo() {
    resetDemo();
    setMode('demo');
  }
  function resetDemo() {
    demoMappings.current = new Map();
    setDemoRun((current) => current + 1);
  }

  return <>
    <a className="skip-link" href="#workbench" onClick={(event) => {
      const target = [...document.querySelectorAll<HTMLElement>('#workbench main')].find((element) => element.getClientRects().length > 0);
      if (!target) return;
      event.preventDefault();
      target.tabIndex = -1;
      target.focus();
    }}>Skip to workbench</a>
    <header className="masthead">
      <div className="masthead-inner">
        <div className="brand"><span className="archive-mark" aria-hidden="true"></span><span>Last Copy</span></div>
        <nav className="case-actions" aria-label="Choose case">
          {mode !== 'local' && mode !== 'demo' && <button className="mast-quiet" onClick={() => setMode('local')}>Switch to local case</button>}
          <button className="mast-quiet" aria-current={mode === 'open' ? 'page' : undefined} onClick={() => setMode('open')}>Open saved case</button>
          <button className="mast-quiet" aria-current={mode === 'verify' ? 'page' : undefined} onClick={() => setMode('verify')}>Verify release</button>
          <button className="mast-quiet" aria-current={mode === 'proof' ? 'page' : undefined} onClick={() => setMode('proof')}>Proof</button>
          {mode === 'demo'
            ? <><button className="mast-quiet" onClick={() => setMode('local')}>Switch to local case</button>
                <button className="mast-primary" onClick={resetDemo}>Reset demo</button></>
            : <button className="mast-primary" onClick={openDemo}>{demoRun ? 'Return to Cedar Street demo' : 'Open Cedar Street demo'}</button>}
        </nav>
      </div>
    </header>
    <div id="workbench" tabIndex={-1}>
      {mode === 'open' && <OpenWorkspace />}
      {mode === 'verify' && <VerifyWorkspace />}
      {mode === 'proof' && <ProofPage openDemo={openDemo} />}
      {mode === 'reviewed' && <ReviewedDemo openDemo={startFreshDemo} />}
      <div className="case-workspace" hidden={mode !== 'local'}><CaseWorkspace demo={false} active={mode === 'local'} saved={localMappings.current}
        openReviewed={reviewedDemoAvailable ? () => setMode('reviewed') : undefined} /></div>
      {demoRun > 0 && <div className="case-workspace" hidden={mode !== 'demo'}><CaseWorkspace key={demoRun} demo active={mode === 'demo'} saved={demoMappings.current} /></div>}
    </div>
  </>;
}






