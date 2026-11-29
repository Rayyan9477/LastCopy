import { useState } from 'react';
import { currentBuild } from '../../domain/build.ts';
import { verifyRelease, verifyReleaseFiles } from '../../verify/integrity.ts';
import type { VerifiedRelease } from '../../verify/integrity.ts';
import { replayRelease } from '../../verify/replay.ts';
import { bundleLimit } from '../../export/zip.ts';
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
  const [replayed, setReplayed] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const heldLabels = release?.records.loans.filter(({ disposition }) => disposition === 'held').map((row) => row.loanId ?? row.key) ?? [];
  const heldSummary = heldLabels.length === 0 ? 'No loans held.'
    : heldLabels.length <= 3 ? heldLabels.join(', ') + ' held.'
      : heldLabels.length + ' loans held, including ' + heldLabels.slice(0, 3).join(', ') + '.';
  function clearReplay() {
    setReplayed('');
    setAnnouncement('');
    setError('');
  }
  function clearVerification() {
    setRelease(undefined);
    clearReplay();
  }
  async function check() {
    const expected = expectedId.trim().toLowerCase();
    setBusy(true);
    clearVerification();
    try {
      if (expected && !isHash(expected)) throw new Error('Enter a 64-character release ID.');
      if (selected.reduce((size, file) => size + file.size, 0) > bundleLimit) throw new Error('The selected release exceeds 200 MiB.');
      if (selected.length === 1) {
        setRelease(await verifyRelease(new Uint8Array(await selected[0].arrayBuffer()), expected || undefined));
      } else {
        const filenames = new Set<string>([...outputs, 'manifest.json']);
        if (selected.length !== filenames.size || new Set(selected.map(({ name }) => name)).size !== filenames.size
            || selected.some(({ name }) => !filenames.has(name))) throw new Error('Choose manifest.json and all eight named outputs.');
        const files = Object.fromEntries(await Promise.all(selected.map(async (file) => [file.name, new Uint8Array(await file.arrayBuffer())])));
        setRelease(await verifyReleaseFiles(files as ReleaseFiles, expected || undefined));
      }
      setAnnouncement('Integrity passed.');
    } catch (error) { setError(error instanceof Error ? error.message : 'Release integrity could not be verified.'); }
    finally { setBusy(false); }
  }
  async function replay(files: OriginalFiles) {
    if (!release) return;
    setBusy(true);
    clearReplay();
    try {
      setReplayed((await replayRelease(release, files, browserIntake)).businessDigest);
      setAnnouncement('Replay matched. ' + heldSummary);
    }
    catch (error) { setError(error instanceof Error ? error.message : 'The release could not be replayed.'); }
    finally { setBusy(false); }
  }
  return <main className="standalone">
    <p className="sr-only" role="status" aria-atomic="true">{announcement}</p>
    <header className="case-heading"><div><h1>Verify a release</h1><p>Check the exported file hashes. Reattach the originals to replay the review.</p></div></header>
    <section className="card">
      <form className="review-form" onSubmit={(event) => { event.preventDefault(); void check(); }}>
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
      {error && <p role="alert" className="alert">{error}</p>}
      {release && <div className="verify-result">
        <h2>✓ Integrity passed</h2>
        <p>{release.manifest.label} · {release.manifest.ledger.loans.accepted} accepted · {release.manifest.ledger.loans.held} held</p>
        <p>Release ID <code>{release.releaseId}</code></p>
        <p>Business digest <code>{release.manifest.businessDigest}</code></p>
        <p className="muted">The release hashes establish content identity. Use the expected release ID from the issuer to check the specific release.</p>
      </div>}
    </section>
    {release && <section className="card"><h2>Replay with originals</h2>
      {release.basis.app.build !== currentBuild.build ? <p className="alert">Replay requires the recorded build <code>{release.basis.app.build}</code>.</p>
        : <OriginalPicker key={release.releaseId} originals={release.basis.originals} busy={busy} onSelectionChange={clearReplay}
          submit={(files) => void replay(files)} action="Replay release" />}
      {replayed && <div className="verify-result" role="region" aria-label="Replay result"><h3>✓ Replay matched</h3><p>Business digest <code>{replayed}</code></p>
        <p>{heldSummary}</p></div>}
    </section>}
  </main>;
}


