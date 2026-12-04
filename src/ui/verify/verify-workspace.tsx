import { useEffect, useRef, useState } from 'react';
import { currentBuild } from '../../domain/build.ts';
import { cedarStreetFiles } from '../../demo/cedar-street.ts';
import { readReviewedCase, reviewedDemoAvailable } from '../../demo/reviewed-case.ts';
import { verifyRelease, verifyReleaseFiles } from '../../verify/integrity.ts';
import type { VerifiedRelease } from '../../verify/integrity.ts';
import { recompute, replayRelease } from '../../verify/replay.ts';
import { receiptFileName } from '../../verify/receipt.ts';
import { download } from '../release/download.ts';
import { bundleLimit, packRelease } from '../../export/zip.ts';
import { makeRelease } from '../../export/bundle.ts';
import type { ReleaseFiles } from '../../export/zip.ts';
import { outputs } from '../../export/manifest.ts';
import { hasText, isHash } from '../../persistence/validation.ts';
import { OriginalPicker } from './original-picker.tsx';
import type { OriginalFiles } from './original-picker.tsx';
import { browserIntake } from './browser-intake.ts';

export function VerifyWorkspace() {
  const [selected, setSelected] = useState<File[]>([]);
  const [expectedId, setExpectedId] = useState('');
  const [release, setRelease] = useState<VerifiedRelease>();
  const [replayed, setReplayed] = useState<{ businessDigest: string; receipt: Uint8Array; name: string }>();
  const epoch = useRef(0);
  const integrityHeading = useRef<HTMLHeadingElement>(null);
  const replayHeading = useRef<HTMLHeadingElement>(null);
  const errorAlert = useRef<HTMLParagraphElement>(null);
  const [announcement, setAnnouncement] = useState('');
  const [error, setError] = useState('');
  useEffect(() => { if (release) integrityHeading.current?.focus(); }, [release]);
  useEffect(() => { if (replayed) replayHeading.current?.focus(); }, [replayed]);
  useEffect(() => { if (error) errorAlert.current?.focus(); }, [error]);
  const [busy, setBusy] = useState(false);
  const heldLabels = release?.records.loans.filter(({ disposition }) => disposition === 'held').map((row) => row.loanId ?? row.key) ?? [];
  const heldSummary = heldLabels.length === 0 ? 'No loans held.'
    : heldLabels.length <= 3 ? heldLabels.join(', ') + ' held.'
      : heldLabels.length + ' loans held, including ' + heldLabels.slice(0, 3).join(', ') + '.';
  // Each clear starts a new epoch, so an async check or replay that resolves later cannot show an earlier result.
  function clearReplay() {
    epoch.current += 1;
    setReplayed(undefined);
    setAnnouncement('');
    setError('');
    setBusy(false);
  }
  function clearVerification() {
    setRelease(undefined);
    clearReplay();
  }
  async function check(load: () => Promise<VerifiedRelease>) {
    clearVerification();
    const mine = epoch.current;
    setBusy(true);
    try {
      const verified = await load();
      if (mine !== epoch.current) return;
      setRelease(verified);
      setAnnouncement('Integrity passed.');
    } catch (error) { if (mine === epoch.current) setError(error instanceof Error ? error.message : 'Release integrity could not be verified.'); }
    finally { if (mine === epoch.current) setBusy(false); }
  }
  function expectedReleaseId() {
    const expected = expectedId.trim().toLowerCase();
    if (expected && !isHash(expected)) throw new Error('Enter a 64-character release ID.');
    return expected || undefined;
  }
  async function checkSelected() {
    const expected = expectedReleaseId();
    if (selected.reduce((size, file) => size + file.size, 0) > bundleLimit) throw new Error('The selected release exceeds 200 MiB.');
    if (selected.length === 1) return verifyRelease(new Uint8Array(await selected[0].arrayBuffer()), expected);
    const filenames = new Set<string>([...outputs, 'manifest.json']);
    if (selected.length !== filenames.size || new Set(selected.map(({ name }) => name)).size !== filenames.size
        || selected.some(({ name }) => !filenames.has(name))) throw new Error('Choose manifest.json and all eight named outputs.');
    const files = Object.fromEntries(await Promise.all(selected.map(async (file) => [file.name, new Uint8Array(await file.arrayBuffer())])));
    return verifyReleaseFiles(files as ReleaseFiles, expected);
  }
  async function loadExample() {
    const expected = expectedReleaseId();
    const doc = await readReviewedCase();
    const { catalogue, catalogueMemo, loans, loansMemo, report } = await cedarStreetFiles(new AbortController().signal);
    const { run } = await recompute(doc.basis, doc.journal, {
      catalogue, 'catalogue-memo': catalogueMemo, loans, 'loans-memo': loansMemo, report,
    }, browserIntake);
    const artifact = await makeRelease(doc, run);
    return verifyRelease(packRelease(artifact.files), expected ?? artifact.releaseId);
  }
  async function replay(files: OriginalFiles) {
    if (!release) return;
    clearReplay();
    const mine = epoch.current;
    setBusy(true);
    try {
      const { businessDigest, receipt } = await replayRelease(release, files, browserIntake);
      if (mine !== epoch.current) return;
      setReplayed({ businessDigest, receipt: receipt.bytes, name: receiptFileName(release.releaseId) });
      setAnnouncement('Replay matched. ' + heldSummary + ' Replay receipt available.');
    }
    catch (error) { if (mine === epoch.current) setError(error instanceof Error ? error.message : 'The release could not be replayed.'); }
    finally { if (mine === epoch.current) setBusy(false); }
  }
  return <main className="standalone">
    <p className="sr-only" role="status" aria-atomic="true">{announcement}</p>
    <header className="case-heading"><div><h1>Verify a release</h1><p>Check the exported file hashes. Reattach the originals to replay the review.</p></div></header>
    <section className="card">
      {reviewedDemoAvailable && !selected.length && !release && <div className="actions">
        <button type="button" className="secondary" disabled={busy} onClick={() => void check(loadExample)}>
          Load Cedar Street release</button>
        <p className="muted">Generates a fresh release in memory from the bundled Cedar Street reviewed case.</p>
      </div>}
      <form className="review-form" onSubmit={(event) => { event.preventDefault(); void check(checkSelected); }}>
        <label className="file-label">Choose release ZIP or individual files
          <input type="file" multiple disabled={busy} aria-label="Choose release files" onChange={(event) => {
            setSelected(Array.from(event.target.files ?? []));
            clearVerification();
          }} /></label>
        <p className="muted">{selected.map(({ name }) => name).filter(hasText).join(', ')}</p>
        <label>Expected release ID <span className="muted">(optional)</span>
          <input value={expectedId} disabled={busy} maxLength={64} onChange={(event) => {
            setExpectedId(event.target.value);
            clearVerification();
          }} />
        </label>
        <button className="primary" disabled={busy || !selected.length}>Check integrity</button>
      </form>
      {error && <p ref={errorAlert} tabIndex={-1} role="alert" className="alert">{error}</p>}
      {release && <div className="verify-result">
        <h2 ref={integrityHeading} tabIndex={-1}>✓ Integrity passed</h2>
        <p>{release.manifest.label} · {release.manifest.ledger.loans.accepted} accepted · {release.manifest.ledger.loans.held} held</p>
        <p>Release ID <code>{release.releaseId}</code></p>
        <p>Business digest <code>{release.manifest.businessDigest}</code></p>
        <p className="muted">The release hashes establish content identity. Use the expected release ID from the issuer to check the specific release.</p>
        <p className="muted">Integrity checks file hashes and consistency among the supplied records. Replay with the original files confirms the label and regenerates the printables.</p>
      </div>}
    </section>
    {release && <section className="card"><h2>Replay with originals</h2>
      {release.basis.app.build !== currentBuild.build ? <p className="alert">Replay requires the recorded build <code>{release.basis.app.build}</code>.</p>
        : <OriginalPicker key={release.releaseId} originals={release.basis.originals} busy={busy} onSelectionChange={clearReplay}
          submit={(files) => void replay(files)} action="Replay release" />}
      {replayed && <div className="verify-result" role="region" aria-label="Replay result"><h3 ref={replayHeading} tabIndex={-1}>✓ Replay matched</h3><p>Business digest <code>{replayed.businessDigest}</code></p>
        <p>{heldSummary}</p>
        {!busy && <div className="receipt-control">
          <h3>Replay receipt</h3>
          <p id="receipt-evidence">Unsigned evidence of a matched replay. Migration decisions are recorded in the reviewed release.</p>
          <p id="receipt-disclosure">This JSON includes reviewer-entered next actions. Review those actions before sharing.</p>
          <button type="button" className="secondary" aria-describedby="receipt-evidence receipt-disclosure"
            onClick={() => download(replayed.name, replayed.receipt, 'application/json')}>Download replay receipt</button>
        </div>}</div>}
    </section>}
  </main>;
}


