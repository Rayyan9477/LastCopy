import { useState } from 'react';
import { cedarStreetFiles } from '../../demo/cedar-street.ts';
import { roleName } from '../../persistence/case-file.ts';
import type { OriginalDescriptor, OriginalRole } from '../../persistence/case-basis.ts';

export type OriginalFiles = Partial<Record<OriginalRole, File>>;
export function OriginalPicker({ originals, busy, action, submit, onSelectionChange }: {
  originals: OriginalDescriptor[]; busy: boolean; action: string; submit: (files: OriginalFiles) => void;
  onSelectionChange?: () => void;
}) {
  const [files, setFiles] = useState<OriginalFiles>({});
  const [error, setError] = useState('');
  const isCedar = originals.some(({ role, name }) => role === 'report' && name === 'Cedar Street control.pdf')
    && originals.every(({ memoKind }) => memoKind !== 'fpt');
  async function loadDemo() {
    setError('');
    try {
      const demo = await cedarStreetFiles(new AbortController().signal);
      const supplied: OriginalFiles = { catalogue: demo.catalogue, 'catalogue-memo': demo.catalogueMemo,
        loans: demo.loans, 'loans-memo': demo.loansMemo, report: demo.report };
      setFiles(supplied);
      submit(supplied);
    } catch (error) { setError(error instanceof Error ? error.message : 'The bundled files could not be prepared.'); }
  }
  return <div className="original-picker">
    {error && <p className="alert" role="alert">{error}</p>}
    <form onSubmit={(event) => { event.preventDefault(); submit(files); }}>
      <div className="original-inventory">{originals.map((source) => <div className="record-card" key={source.role}>
        <strong>{roleName(source)} · {source.name}</strong><p><code>{source.sha256}</code></p>
        <label className="file-label">Choose {roleName(source).toLowerCase()}
          <input type="file" disabled={busy} aria-label={'Choose ' + roleName(source).toLowerCase()} onChange={(event) => {
            const file = event.target.files?.[0];
            setFiles((previous) => ({ ...previous, [source.role]: file }));
            onSelectionChange?.();
          }} /></label>
        {files[source.role] && <p className="muted">Selected {files[source.role]!.name}</p>}
      </div>)}</div>
      <div className="actions">
        <button type="submit" className="primary" disabled={busy || !originals.every(({ role }) => files[role])}>{action}</button>
        {isCedar && <button type="button" className="secondary" disabled={busy} onClick={() => void loadDemo()}>Use Cedar Street originals</button>}
      </div>
    </form>
  </div>;
}
