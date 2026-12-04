import { cedarStreetFiles } from '../../demo/cedar-street.ts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { openReport } from '../../evidence/browser-report.ts';
import type { LocalReport } from '../../evidence/report.ts';
import { listStored, openStored } from '../../persistence/autosave.ts';
import type { CaseSummary } from '../../persistence/autosave.ts';
import { caseFileLimit, decodeCase } from '../../persistence/case-file.ts';
import type { CaseDocument } from '../../persistence/case-file.ts';
import { reattachOriginals } from '../../verify/replay.ts';
import type { ReviewBase } from '../../domain/review-types.ts';
import { ReviewSession } from '../review/review-board.tsx';
import { browserIntake } from '../verify/browser-intake.ts';
import { OriginalPicker } from '../verify/original-picker.tsx';
import type { OriginalFiles } from '../verify/original-picker.tsx';

export function OpenWorkspace() {
  const [saved, setSaved] = useState<CaseSummary[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const [opened, setOpened] = useState<{ doc: CaseDocument; stored: boolean; separate: boolean }>();
  const [separate, setSeparate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const openHeading = useRef<HTMLHeadingElement>(null);
  const wasOpened = useRef(false);
  useEffect(() => {
    if (opened) {
      wasOpened.current = true;
    } else if (wasOpened.current) {
      wasOpened.current = false;
      openHeading.current?.focus();
    }
  }, [opened]);
  useEffect(() => {
    let live = true;
    void listStored().then((items) => { if (live) setSaved(items); }).catch(() => { if (live) setUnavailable(true); });
    return () => { live = false; };
  }, [opened]);
  async function open(load: () => Promise<CaseDocument | null>, stored: boolean, asSeparate = false) {
    setBusy(true); setError('');
    try {
      const doc = await load();
      if (!doc) throw new Error('That browser case is no longer saved.');
      setOpened({ doc, stored, separate: asSeparate });
      setSeparate(false);
    } catch (error) { setError(error instanceof Error ? error.message : 'The case could not be opened.'); }
    finally { setBusy(false); }
  }
  if (opened) return <ReopenedCase key={opened.doc.caseDigest} {...opened} close={() => setOpened(undefined)} />;
  return <main className="standalone">
    <header className="case-heading"><div><h1 ref={openHeading} tabIndex={-1}>Open a case</h1><p>Open a downloaded case or continue a browser autosave.</p></div></header>
    <section className="card">
      <h2>Portable case</h2>
      <label className="citation"><input type="checkbox" checked={separate} disabled={busy}
        onChange={(event) => setSeparate(event.target.checked)} /> Open as a separate case</label>
      <p className="muted">Use a separate case to keep a different browser revision and continue this file’s review.</p>
      <label className="file-label">Choose case file<input type="file" aria-label="Choose case file" accept=".json,application/json" disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void open(async () => {
            if (file.size > caseFileLimit) throw new Error('The case file exceeds 128 MiB.');
            return decodeCase(new Uint8Array(await file.arrayBuffer()));
          }, false, separate);
        }} /></label>
      {error && <p role="alert" className="alert">{error}</p>}
    </section>
    <section className="card">
      <h2>Browser saves</h2>
      {unavailable ? <p className="muted">Browser storage is unavailable. Open a downloaded case file.</p>
        : !saved.length ? <p className="muted">No cases saved in this browser.</p>
          : <ul className="release-files">{saved.map((entry) => <li key={entry.id}>
            <button type="button" className="secondary" disabled={busy} onClick={() => void open(() => openStored(entry.id), true)}>
              Open saved revision {entry.revision} · {new Date(entry.updatedAt).toLocaleString()}</button>
            <code>{entry.id}</code></li>)}</ul>}
    </section>
  </main>;
}

export function ReopenedCase({ doc, stored, close, synthetic = false, separate = false }: {
  doc: CaseDocument; stored: boolean; close: () => void; synthetic?: boolean; separate?: boolean;
}) {
  const [caseId] = useState(() => synthetic || separate ? crypto.randomUUID() : doc.caseId);
  const [base, setBase] = useState<ReviewBase>();
  const [report, setReport] = useState<LocalReport | null>(null);
  const [actor, setActor] = useState(doc.journal.decisions.at(-1)?.actor ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const mainRef = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => () => { if (report) void report.destroy().catch(() => {}); }, [report]);
  const load = useCallback(async (getFiles: (signal: AbortSignal) => Promise<OriginalFiles>) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setError('');
    try {
      const files = await getFiles(controller.signal);
      controller.signal.throwIfAborted();
      const value = await reattachOriginals(doc.basis, files, browserIntake);
      controller.signal.throwIfAborted();
      if (doc.basis.prepared.control.kind === 'report' && files.report) {
        const original = await openReport(files.report, controller.signal);
        if (controller.signal.aborted) { await original.destroy(); return; }
        setReport(original);
      }
      setBase(value);
      request.current = null;
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Originals could not be reattached.');
    } finally { if (!controller.signal.aborted) setBusy(false); }
  }, [doc.basis]);
  useEffect(() => {
    heading.current?.focus();
    if (synthetic) {
      void load(async (signal) => {
        const files = await cedarStreetFiles(signal);
        return { catalogue: files.catalogue, 'catalogue-memo': files.catalogueMemo,
          loans: files.loans, 'loans-memo': files.loansMemo, report: files.report };
      });
    }
    return () => { request.current?.abort(); };
  }, [synthetic, load]);
  useEffect(() => {
    if (synthetic || !base || !mainRef.current) return;
    const main = mainRef.current;
    const focusSummary = () => {
      const target = main.querySelector<HTMLHeadingElement>('section[aria-label="Reconciliation summary"] h2');
      if (!target) return false;
      target.tabIndex = -1;
      target.focus();
      return true;
    };
    if (focusSummary()) return;
    const observer = new MutationObserver(() => {
      if (focusSummary()) observer.disconnect();
    });
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [base, synthetic]);
  return <main ref={mainRef} className="standalone standalone-review">
    <header className="case-heading"><div><h1 ref={heading} tabIndex={-1}>{synthetic ? 'Cedar Street reviewed example' : 'Reopened archive case'}</h1>
      <p>{synthetic ? 'Bundled synthetic review' : separate ? 'Separate copy of revision ' + doc.revision : 'Saved revision ' + doc.revision} · Branch {doc.basis.prepared.scope.branch}
        {' · '}{doc.basis.prepared.scope.controlDate}</p></div>
      <button type="button" className="secondary" onClick={close}>{synthetic ? 'Start a fresh Cedar Street review' : 'Choose another case'}</button></header>
    {!base && <section className="card"><h2>Reattach originals</h2>
      <p className="muted">The case fingerprint passed. Each original must match the recorded hash and source role.</p>
      {synthetic && !error ? <p role="status" className="muted">Checking the bundled originals against their recorded hashes…</p> :
        <OriginalPicker originals={doc.basis.originals} busy={busy} submit={(files) => void load(async () => files)} action="Reattach originals" />}
      {error && <p className="alert" role="alert">{error}</p>}
    </section>}
    <ReviewSession caseId={caseId} initial={doc} base={base} inventory={doc.basis} visible={!!base} active={!!base}
      stored={stored} actor={actor} setActor={setActor} report={report} />
  </main>;
}
