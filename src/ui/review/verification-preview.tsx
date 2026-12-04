import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import type { Manifest } from '../../export/manifest.ts';
import type { ReviewRun } from '../../domain/reconcile.ts';
import { rowLabel } from './issue-evidence.tsx';
import { verificationRows } from '../../export/verification-sheet.ts';

export function VerificationPreview({ run, manifest, close }: { run: ReviewRun; manifest: Manifest; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  useEffect(() => {
    const target = dialog.current;
    target?.showModal();
    return () => { if (target?.open) target.close(); };
  }, []);
  const digests = [['Basis', manifest.basisDigest], ['Decisions', manifest.decisionSetDigest], ['Business', manifest.businessDigest]];
  return createPortal(<dialog ref={dialog} className="sheet-dialog" aria-labelledby={heading} onClose={close}>
    <div className="sheet-head"><div><h2 id={heading}>Shelf-check verification sheet</h2>
      <p>{manifest.label} · Control {manifest.dates.control} · Cutover {manifest.dates.cutover}</p></div>
      <button className="quiet print-controls" type="button" onClick={() => dialog.current?.close()}>Close sheet</button></div>
    <dl className="sheet-digests">
      {digests.map(([label, digest]) => <div key={label}><dt>{label}</dt><dd><code>{digest.slice(0, 12)}</code></dd></div>)}
    </dl>
    <table className="sheet-table"><caption>Rows selected for verification</caption>
      <thead><tr><th scope="col">Physical row / ID</th><th scope="col">Tool</th><th scope="col">Borrower ref</th>
        <th scope="col">Selection and check</th><th scope="col">Result / date</th></tr></thead>
      <tbody>{verificationRows(run).map((row) => <tr key={row.key}>
        <th scope="row">{rowLabel(row.key)} · {row.id}</th>
        <td>{row.item}{row.label && <><br />{row.label}</>}</td><td>{row.borrower}</td>
        <td>{row.reasons}<br />{row.action}</td><td>□ Present<br />□ Absent<br />□ Unclear<br />Date __________</td>
      </tr>)}</tbody></table>
    <p className="sheet-signature">Reviewer _______________________ · Date __________________</p>
    <h3>Full release digests</h3>
    <dl className="sheet-digests">
      {digests.map(([label, digest]) => <div key={label}><dt>{label}</dt><dd><code>{digest}</code></dd></div>)}
    </dl>
    <div className="actions print-controls"><button type="button" className="primary" onClick={() => window.print()}>Print sheet</button></div>
  </dialog>, document.body);
}
