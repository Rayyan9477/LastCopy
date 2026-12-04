import { useId, useRef, useState } from 'react';
import type { ReviewRun } from '../../domain/reconcile.ts';
import { makeRelease } from '../../export/bundle.ts';
import type { ReleaseArtifact } from '../../export/bundle.ts';
import { packRelease } from '../../export/zip.ts';
import { encodeCase } from '../../persistence/case-file.ts';
import type { CaseDocument } from '../../persistence/case-file.ts';
import { download } from './download.ts';
import type { useAutosave } from './use-autosave.ts';

export function CaseRelease({ doc, run, vault, disabled }: {
  doc: CaseDocument; run: ReviewRun; vault: ReturnType<typeof useAutosave>; disabled: boolean;
}) {
  const [error, setError] = useState('');
  const autosave = useRef<HTMLInputElement>(null);
  const saveReason = useId();
  const [busy, setBusy] = useState(false);
  const [releases, setReleases] = useState<ReleaseArtifact[]>([]);
  const [copied, setCopied] = useState(false);
  const [selected, setSelected] = useState('');
  const name = 'archive-' + doc.basis.prepared.scope.controlDate;
  const recent = releases.find(({ releaseId }) => releaseId === selected);
  const current = recent?.manifest.basisDigest === run.basisDigest && recent?.manifest.decisionSetDigest === run.decisionSetDigest;
  async function act(work: () => void | Promise<void>) {
    setError('');
    setBusy(true);
    try { await work(); }
    catch (error) { setError(error instanceof Error ? error.message : 'The selected action could not be completed.'); }
    finally { setBusy(false); }
  }
  return <section className="card case-release" aria-label="Save and release">
    <div className="card-title"><div><h2>Save and release</h2><p className="muted">Case revision {doc.revision} · {run.label}</p></div>
      <button type="button" className="primary" disabled={busy || disabled} onClick={() => void act(async () => {
        const release = await makeRelease(doc, run);
        setReleases((existing) => existing.some(({ releaseId }) => releaseId === release.releaseId) ? existing : [release, ...existing]);
        setSelected(release.releaseId);
        setCopied(false);
      })}>Release · {run.label}</button></div>
    {vault.error && <p className="alert" role="alert">{vault.error}</p>}
    {error && <p className="alert" role="alert">{error}</p>}
    <div className="actions">
      <button type="button" className="secondary" disabled={busy || disabled} onClick={() => void act(() =>
        download(name + '.lastcopy-case.json', encodeCase(doc), 'application/json'))}>Download case file</button>
      {(vault.autoSave || vault.hasStored) && <button type="button" className="quiet" disabled={busy || disabled || vault.locking || vault.readOnly}
        aria-describedby={vault.readOnly ? saveReason : undefined}
        onClick={() => {
          if (window.confirm('Delete this browser autosave? Downloaded case files are separate.')) {
            autosave.current?.focus();
            void act(vault.erase);
          }
        }}>
        Delete browser copy</button>}
    </div>
    <label className="citation"><input ref={autosave} type="checkbox" checked={vault.autoSave} aria-disabled={busy || undefined}
      aria-describedby={vault.readOnly ? saveReason : undefined}
      disabled={disabled || vault.locking || vault.readOnly} onChange={(event) => {
        const choice = event.target.checked;
        if (!busy) void act(() => vault.choose(choice, doc));
      }} /> Autosave to this browser</label>
    {vault.readOnly && <p className="muted" id={saveReason}>Browser saves can only be changed by the tab that can edit this case.</p>}
    <p className="muted">Case files and browser saves contain mappings, confirmed report values, decisions and cited excerpts. Reopening requires the original archive files.</p>
    {releases.length > 0 && <div className="release-inspection">
      <label>Release history<select value={selected} onChange={(event) => { setSelected(event.target.value); setCopied(false); }}>
        {releases.map((item) => <option key={item.releaseId} value={item.releaseId}>{item.manifest.label} · {item.releaseId.slice(0, 12)}</option>)}
      </select></label>
      {recent && <>
        <p className="muted">{current ? 'Current release' : 'Earlier release'} · {recent.manifest.comparison.level} · {recent.manifest.comparison.state}</p>
        <dl className="release-digests">
          <div><dt>Release ID</dt><dd><code>{recent.releaseId}</code></dd></div>
          <div><dt>Basis</dt><dd><code>{recent.manifest.basisDigest}</code></dd></div>
          <div><dt>Decisions</dt><dd><code>{recent.manifest.decisionSetDigest}</code></dd></div>
          <div><dt>Business</dt><dd><code>{recent.manifest.businessDigest}</code></dd></div>
        </dl>
        <div className="actions">
          <button type="button" className="primary" disabled={busy} onClick={() => void act(() =>
            download(name + '.lastcopy-release.zip', packRelease(recent.files), 'application/zip'))}>Download release ZIP</button>
          <button type="button" className="secondary" disabled={busy} onClick={() => void act(async () => {
            await navigator.clipboard.writeText(recent.releaseId); setCopied(true);
          })}>{copied ? 'Release ID copied' : 'Copy release ID'}</button>
        </div>
        <details><summary>Individual files and print sheets</summary><ul className="release-files">
          {(['handoff.html', 'verification-sheet.html', 'manifest.json', ...recent.manifest.outputs
            .map(({ path }) => path).filter((path) => !path.endsWith('.html'))] as const).map((path) =>
            <li key={path}><button type="button" className="quiet" onClick={() => download(path, recent.files[path],
              path.endsWith('.html') ? 'text/html' : 'application/octet-stream')}>Download {path}</button></li>)}
        </ul><p className="muted">Open either HTML file in a browser and choose Print.</p></details>
      </>}
    </div>}
  </section>;
}

