import { useEffect, useRef, useState } from 'react';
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
  const [opened, setOpened] = useState<{ doc: CaseDocument; stored: boolean }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    void listStored().then((items) => { if (live) setSaved(items); }).catch(() => { if (live) setUnavailable(true); });
    return () => { live = false; };
  }, [opened]);
  async function open(load: () => Promise<CaseDocument | null>, stored: boolean) {
    setBusy(true); setError('');
    try {
      const doc = await load();
      if (!doc) throw new Error('That browser case is no longer saved.');
      setOpened({ doc, stored });
    } catch (error) { setError(error instanceof Error ? error.message : 'The case could not be opened.'); }
    finally { setBusy(false); }
  }
  if (opened) return <ReopenedCase key={opened.doc.caseDigest} {...opened} close={() => setOpened(undefined)} />;
  return <main className="standalone">
    <header className="case-heading"><div><h1>Open a case</h1><p>Open a downloaded case or continue a browser autosave.</p></div></header>
    <section className="card">
      <h2>Portable case</h2>
      <label className="file-label">Choose case file<input type="file" aria-label="Choose case file" accept=".json,application/json" disabled={busy}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void open(async () => {
            if (file.size > caseFileLimit) throw new Error('The case file exceeds 128 MiB.');
            return decodeCase(new Uint8Array(await file.arrayBuffer()));
          }, false);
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

function ReopenedCase({ doc, stored, close }: { doc: CaseDocument; stored: boolean; close: () => void }) {
  const [base, setBase] = useState<ReviewBase>();
  const [report, setReport] = useState<LocalReport | null>(null);
  const [actor, setActor] = useState(doc.journal.decisions.at(-1)?.actor ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => { request.current?.abort(); }, []);
  useEffect(() => () => { if (report) void report.destroy().catch(() => {}); }, [report]);
  async function load(files: OriginalFiles) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setBusy(true); setError('');
    try {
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
  }
  return <main className="standalone standalone-review">
    <header className="case-heading"><div><h1>Reopened archive case</h1><p>Saved revision {doc.revision} · Branch {doc.basis.prepared.scope.branch}
      {' · '}{doc.basis.prepared.scope.controlDate}</p></div><button type="button" className="secondary" onClick={close}>Choose another case</button></header>
    {!base && <section className="card"><h2>Reattach originals</h2>
      <p className="muted">The case fingerprint passed. Each original must match the recorded hash and source role.</p>
      <OriginalPicker originals={doc.basis.originals} busy={busy} submit={(files) => void load(files)} action="Reattach originals" />
      {error && <p className="alert" role="alert">{error}</p>}
    </section>}
    <ReviewSession caseId={doc.caseId} initial={doc} base={base} inventory={doc.basis} visible={!!base} active={!!base}
      stored={stored} actor={actor} setActor={setActor} report={report} />
  </main>;
}
