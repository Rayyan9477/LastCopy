import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Manifest } from '../../export/manifest.ts';
import type { ReviewRun } from '../../domain/reconcile.ts';
import { rowLabel } from './issue-evidence.tsx';

export function VerificationPreview({ run, manifest, close }: { run: ReviewRun; manifest: Manifest; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const target = dialog.current;
    target?.showModal();
    return () => { if (target?.open) target.close(); };
  }, []);
  const rows = new Map(run.rows.map((row) => [row.key, row]));
  return createPortal(<dialog ref={dialog} className="sheet-dialog" aria-labelledby={heading} onClose={close}>
    <div className="sheet-head"><div><h2 id={heading}>Shelf-check verification sheet</h2>
      <p>{manifest.label} · Control {manifest.dates.control} · Cutover {manifest.dates.cutover}</p></div>
      <button className="quiet print-controls" type="button" onClick={() => dialog.current?.close()}>Close sheet</button></div>
    <dl className="sheet-digests">
      <div><dt>Basis</dt><dd><code>{manifest.basisDigest}</code></dd></div>
      <div><dt>Decisions</dt><dd><code>{manifest.decisionSetDigest}</code></dd></div>
      <div><dt>Business</dt><dd><code>{manifest.businessDigest}</code></dd></div>
    </dl>
    <table className="sheet-table"><caption>Rows selected for verification</caption>
      <thead><tr><th scope="col">Physical row / ID</th><th scope="col">Item</th><th scope="col">Check requested</th><th scope="col">Result / date</th></tr></thead>
      <tbody>{run.sample.map((key) => {
        const row = rows.get(key);
        const next = run.issues.find((issue) => issue.state === 'held' && issue.rows.includes(key) && issue.decision?.nextAction)?.decision?.nextAction;
        return <tr key={key}><th scope="row">{rowLabel(key)} · {row?.id ?? 'Unknown'}</th><td>{row?.effectiveItem || 'Unknown'}</td>
          <td>{next ?? (row?.disposition === 'held' ? 'Investigate held row' : 'Verify against source or shelf')}</td>
          <td>□ Present<br />□ Absent<br />□ Unclear<br />Date __________</td></tr>;
      })}</tbody></table>
    <p className="sheet-signature">Reviewer _______________________ · Date __________________</p>
    <div className="actions print-controls"><button type="button" className="primary" onClick={() => window.print()}>Print sheet</button></div>
  </dialog>, document.body);
}
