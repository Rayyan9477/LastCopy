import { useRef } from 'react';
import { decodeFieldText, declaredCodePage } from '../../formats/codepages/index.ts';
import type { TableRole } from '../../formats/types.ts';
import { tableRoles } from './use-setup.ts';
import type { Setup } from './use-setup.ts';

const names = { catalogue: 'Catalogue', loans: 'Loan table' };
export const hex = (value: number) => `0x${value.toString(16).toUpperCase().padStart(2, '0')}`;
export const rawHex = (bytes: Uint8Array) => Array.from(bytes.subarray(0, 48), (byte) => hex(byte).slice(2)).join(' ') + (bytes.length > 48 ? ' …' : '');

function SourceCard({ setup, role }: { setup: Setup; role: TableRole }) {
  const slot = setup.slots[role];
  const pairingStatus = useRef<HTMLElement>(null);
  const result = slot.result?.adapter;
  const namesake = role === 'catalogue' ? 'catalogue' : 'loan';
  const sampleRow = result?.rows.find((row) => row.fields.some((field) => field.memo));
  const sample = sampleRow?.fields.find((field) => field.memo)?.memo;
  const memo = result?.memo;
  const limitedMemos = result?.diagnostics.filter(({ code }) => code === 'MEMO_PAYLOAD_LIMITED').length ?? 0;
  let note: string | undefined;
  if (sample && result) {
    const codePage = setup.mappings[role]?.codePage || declaredCodePage(result.header.codePageMark);
    try {
      if (codePage && codePage !== 'leave-undecoded') note = decodeFieldText(sample.bytes, codePage);
      else if (!sample.bytes.some((byte) => byte >= 128)) note = decodeFieldText(sample.bytes, 'windows-1252');
    } catch {
      note = undefined;
    }
  }
  const profile = result?.profileId === 'A-dbase3' ? 'dBASE III PLUS'
    : result?.profileId === 'B-vfp' ? 'Visual FoxPro' : 'Unsupported profile';
  const expectedMemoKind = result?.profileId === 'A-dbase3' ? 'dbt' : result?.profileId === 'B-vfp' ? 'fpt' : undefined;
  const pairingLabel = slot.pairing ? 'Confirmed' : memo?.pairing === 'structurally-consistent' ? 'Structure checked' : memo?.pairing === 'inconsistent' ? 'Inconsistent' : 'Missing';
  return <article className="source-card">
    <header className="card-title"><div><h3>{names[role]}</h3><p className="filename">{slot.table?.name || 'No table chosen'}</p></div>
      {result && <span className={result.profileId ? 'tag good' : 'tag caution'}>{profile}</span>}
    </header>
    <div className="upload-grid">
      <label className="file-label">Choose {namesake} DBF<input type="file" accept=".dbf" aria-label={`Choose ${namesake} DBF`}
        onChange={(event) => { const file = event.target.files?.[0]; if (file) setup.setSource(role, { table: file }); event.target.value = ''; }} /></label>
      <label className="file-label">Choose {namesake} memo<input type="file" accept=".dbt,.fpt" multiple aria-label={`Choose ${namesake} memo`}
        onChange={(event) => { if (event.target.files?.length) setup.setCompanions(role, Array.from(event.target.files)); event.target.value = ''; }} /></label>
    </div>
    {slot.companions.length > 0 && <div className="companion-choice">
      <label>Memo companion<select value={slot.memoIndex ?? ''} aria-label={`Select ${namesake} memo companion`}
        onChange={(event) => setup.setSource(role, { memoIndex: event.target.value === '' ? undefined : Number(event.target.value) })}>
        <option value="">Use sole compatible file</option>
        {slot.companions.map(({ file, kind }, index) => <option value={index} key={index}>
          {file.name} ({kind.toUpperCase()}{expectedMemoKind && kind !== expectedMemoKind ? ` — mismatched kind, expected ${expectedMemoKind.toUpperCase()}` : ''})
        </option>)}
      </select></label>
      <button type="button" className="quiet" onClick={() => setup.setCompanions(role, [])}>Remove companions</button>
    </div>}
    {slot.failure && <p className="alert" role="alert">{slot.failure}</p>}
    {result && <>
      <dl className="archive-stats">
        <div><dt>Version byte</dt><dd>{result.header.version === null ? 'Unknown' : hex(result.header.version)}</dd></div>
        <div><dt>Rows read / declared</dt><dd>{result.coverage.observedRows} / {result.coverage.declaredRows}</dd></div>
        <div><dt>Unread bytes</dt><dd>{result.coverage.unreadTailBytes}</dd></div>
        <div><dt>Memo pairing</dt><dd ref={pairingStatus} tabIndex={-1} className={slot.pairing ? 'ok' : ''}>
          <span role="status">{memo ? pairingLabel : 'None declared'}</span></dd></div>
      </dl>
      {slot.result?.memoSelection.state === 'ambiguous' && <p className="alert">More than one memo is compatible. Select one and read the archive again.</p>}
      {limitedMemos > 0 && <p className="alert">{limitedMemos === 1 ? 'One memo field was' : limitedMemos + ' memo fields were'}
        {' '}left unread by the size limit. Check those notes in the original archive if you need them for review.</p>}
      {result.diagnostics.length > 0 && (() => {
        const notices = [
          ...result.diagnostics.filter((item) => item.locator.recordOrdinal === undefined),
          ...result.diagnostics.filter((item) => item.locator.recordOrdinal !== undefined),
        ];
        return <details className="diagnostics"><summary>{result.diagnostics.length} intake {result.diagnostics.length === 1 ? 'notice' : 'notices'}</summary>
          <ul>{notices.slice(0, 30).map(({ code, locator, detail }, index) => <li key={index}>
            {code === 'CODEPAGE_UNDECLARED' ? 'No declared code page. Check the field mapping for high-bit text.'
              : code === 'CODEPAGE_UNSUPPORTED' ? 'Unsupported code-page mark. Check the field mapping for high-bit text.'
              : <><code>{code}</code> at {hex(locator.byteRange.start)}{detail && <span> {detail}</span>}</>}
          </li>)}</ul>
          {result.diagnostics.length > 30 && <p>Showing the first 30 notices.</p>}</details>;
      })()}
      {sample && memo?.pairing === 'structurally-consistent' && <details className="diagnostics"><summary>Spot-check memo pairing</summary>
        <p><strong>Record {sample.locator.recordOrdinal}</strong> <code>{sample.locator.field} · {hex(sample.locator.byteRange.start)}</code></p>
        <blockquote>{note || rawHex(sample.bytes)}</blockquote>
        {!setup.actor.trim() && <p className="muted">Enter the reviewer name below to confirm pairing.</p>}
        {slot.pairing ? <p className="ok">Checked by {slot.pairing.actor}.</p> : <button type="button" className="secondary"
          disabled={!setup.actor.trim()} onClick={() => {
            setup.confirmPairing(role, sample.locator);
            pairingStatus.current?.focus();
          }}>Confirm {namesake} memo pairing</button>}
      </details>}
    </>}
  </article>;
}

export function Sources({ setup }: { setup: Setup }) {
  return <>
    <div className="section-heading"><div><h2>Read the archive</h2><p>Open the catalogue and loan table with their companion memo files.</p></div></div>
    <div className="source-stack">{tableRoles.map((role) => <SourceCard key={role} setup={setup} role={role} />)}</div>
    <div className="card report-file"><div><h3>Control report</h3><p className="filename">{setup.report?.name || (setup.reportBusy ? 'Opening report…' : 'No report attached')}</p></div>
      <label className="file-label">{setup.report ? 'Replace report' : 'Attach report'}<input type="file" aria-label="Attach control report" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" onChange={(event) => {
        const file = event.target.files?.[0]; if (file) void setup.attachReport(file); event.target.value = '';
      }} /></label>
    </div>
    <label className="reviewer-field">Reviewer name or initials<input value={setup.actor} maxLength={100} onChange={(event) => setup.setActor(event.target.value)} /></label>
    <div className="actions">
      {setup.archiveBusy ? <button className="secondary" onClick={setup.cancelReading}>Cancel reading</button>
        : <button className="secondary" onClick={() => void setup.openArchive()} disabled={!tableRoles.some((role) => setup.slots[role].table && !setup.slots[role].result)}>Read archive</button>}
      <button className="primary" disabled={!setup.slots.catalogue.result || !setup.slots.loans.result} onClick={() => setup.setStage('mapping')}>Review field mapping</button>
      {setup.demo && !setup.archiveBusy && setup.slots.catalogue.table && setup.slots.loans.table &&
        <button type="button" className="quiet" onClick={setup.slowReadDemo}>Try a slow read</button>}
      {setup.progress && <span className="muted" aria-label="Archive read progress">
        {setup.progress.source} {setup.progress.bytesRead.toLocaleString()} / {setup.progress.totalBytes.toLocaleString()} bytes
      </span>}
    </div>
    <p role="status" className="muted">{setup.readNotice}</p>
  </>;
}


