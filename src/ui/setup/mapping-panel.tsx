import { useMemo } from 'react';
import { centuryPivotRange, locateMappedField } from '../../domain/mapping.ts';
import type { CharacterDatePolicy, TableMapping } from '../../domain/mapping.ts';
import { compareDatePolicies } from '../../domain/policy-evidence.ts';
import { declaredCodePage } from '../../formats/codepages/index.ts';
import type { AdapterResult } from '../../formats/types.ts';
import { validDate } from '../../evidence/control-lines.ts';
import { sampleValues } from './preview.ts';
import { hex, rawHex } from './sources.tsx';
import { tableRoles } from './use-setup.ts';
import type { Setup } from './use-setup.ts';

const purposes = {
  itemCode: 'Item code', branch: 'Branch', displayLabel: 'Item description',
  loanId: 'Loan ID', borrowerRef: 'Borrower reference', issueDate: 'Issue date', returnDate: 'Return date',
} as const;
const catalogueColumns = ['itemCode', 'branch', 'displayLabel'] as const;
const loanColumns = ['loanId', 'itemCode', 'borrowerRef', 'branch', 'issueDate', 'returnDate'] as const;
const formats = ['DD/MM/YY', 'MM/DD/YY', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'] as const;
const codePages = ['cp437', 'cp850', 'windows-1252', 'windows-1250', 'windows-1251', 'windows-1253',
  'windows-1254', 'windows-1255', 'windows-1256', 'windows-874', 'ibm866', 'macintosh',
  'x-mac-cyrillic', 'big5', 'euc-kr', 'gbk', 'shift_jis', 'leave-undecoded'];
const stateLabels: Record<string, string> = { blank: 'Blank', null: 'Null', malformed: 'Malformed', undecoded: 'Undecoded' };

function CodePageEvidence({ source, field }: { source: AdapterResult; field: string }) {
  const row = source.rows.find((entry) => entry.fields.some((item) => item.field === field && item.rawBytes.some((byte) => byte >= 128)));
  const observed = row?.fields.find((item) => item.field === field);
  if (!row || !observed) return <p className="muted">No non-ASCII bytes in the mapped text preview.</p>;
  const a = locateMappedField(source, row, field, 'cp437').value;
  const b = locateMappedField(source, row, field, 'cp850').value;
  const identity = row.fields.find((item) => item.field === (source.role === 'catalogue' ? 'TOOLNO' : 'LOANNO'));
  const id = identity ? locateMappedField(source, row, identity.field, 'leave-undecoded').value : undefined;
  return <div className="encoding-evidence">
    <p className="filename">{id ? `${id} · ` : ''}Record {row.ordinal} · {field} · {hex(observed.byteRange.start)}</p>
    <div className="split-evidence">
      <div><strong>CP437</strong><p>{a}</p></div>
      <div><strong>CP850</strong><p>{b}</p></div>
    </div>
    <code>{rawHex(observed.rawBytes)}</code>
  </div>;
}

function MappingCard({ setup, mapping, source }: { setup: Setup; mapping: TableMapping; source: AdapterResult }) {
  const role = mapping.role === 'loans' ? 'Loan table' : 'Catalogue';
  const columns: Record<string, string | undefined> = mapping.fields;
  const available = source.fields.filter((item) => item.supported && !item.system);
  const hasCharacterDates = mapping.role === 'loans'
    && available.some((item) => item.type === 'C' && [mapping.fields.issueDate, mapping.fields.returnDate].includes(item.name));
  const activePolicy = mapping.role === 'loans' ? mapping.characterDatePolicy : undefined;
  const pivot = activePolicy && 'centuryPivot' in activePolicy ? activePolicy.centuryPivot : 50;
  const samples = useMemo(() => sampleValues(source, mapping), [source, mapping]);
  const policyEvidence = useMemo(() => {
    if (mapping.role !== 'loans' || !hasCharacterDates || !mapping.fields.issueDate || !mapping.fields.returnDate
        || !mapping.codePage || !validDate(setup.scope.controlDate) || !validDate(setup.scope.cutoverDate)
        || setup.scope.controlDate > setup.scope.cutoverDate) return undefined;
    try {
      const policies = activePolicy?.format.endsWith('YYYY') && activePolicy.format !== 'YYYY-MM-DD'
        ? [{ format: 'DD/MM/YYYY' }, { format: 'MM/DD/YYYY' }] as const
        : [{ format: 'DD/MM/YY', centuryPivot: pivot }, { format: 'MM/DD/YY', centuryPivot: pivot }] as const;
      return compareDatePolicies({ result: source, mapping, schemaFingerprint: mapping.schemaFingerprint,
        policies, controlDate: setup.scope.controlDate, cutoverDate: setup.scope.cutoverDate });
    } catch { return undefined; }
  }, [source, mapping, hasCharacterDates, activePolicy, pivot, setup.scope.controlDate, setup.scope.cutoverDate]);
  function setPolicy(format: string) {
    if (mapping.role !== 'loans') return;
    const next = formats.find((item) => item === format);
    const policy = next === 'DD/MM/YY' || next === 'MM/DD/YY'
      ? { format: next, centuryPivot: pivot } : next ? { format: next } as CharacterDatePolicy : undefined;
    setup.setMapping({ ...mapping, characterDatePolicy: policy });
  }

  return <article className="card mapping-card">
    <header className="card-title"><div><h3>{role} mapping</h3><p className="filename">{setup.slots[mapping.role].table?.name}</p></div>
      {setup.reused.includes(mapping.role) && <span className="tag good">Saved schema match</span>}
    </header>
    <div className="field-grid">{(mapping.role === 'loans' ? loanColumns : catalogueColumns).map((purpose) => {
      const isDate = purpose === 'issueDate' || purpose === 'returnDate';
      const optional = purpose === 'displayLabel' || (mapping.role === 'catalogue' && purpose === 'branch');
      return <label key={purpose}>{purposes[purpose]}<select aria-label={`${role} ${purposes[purpose].toLowerCase()}`}
        value={columns[purpose] ?? ''} onChange={(event) => setup.setMapping({
          ...mapping, fields: { ...mapping.fields, [purpose]: optional && !event.target.value ? undefined : event.target.value },
        } as TableMapping)}>
        <option value="">{optional ? 'Optional · no column' : 'Choose field'}</option>
        {available.filter((item) => (isDate ? ['C', 'D'] : ['C', 'N', 'I']).includes(item.type)).map((item) =>
          <option key={item.name} value={item.name}>{item.name} ({item.type})</option>)}
      </select></label>;
    })}</div>
    <label className="single-field">{role} code page<select value={mapping.codePage} onChange={(event) => setup.setMapping({ ...mapping, codePage: event.target.value })}>
      <option value="">Choose code page</option>{codePages.map((page) => <option key={page} value={page}>{page === 'leave-undecoded' ? 'Leave undecoded' : page.toUpperCase()}</option>)}
    </select></label>
    <p className="muted">Header mark <code>{hex(source.header.codePageMark)}</code>{declaredCodePage(source.header.codePageMark) ? ` · ${declaredCodePage(source.header.codePageMark)}` : ' · no supported declared code page'}</p>
    <CodePageEvidence source={source} field={mapping.role === 'catalogue' ? mapping.fields.displayLabel || mapping.fields.itemCode : mapping.fields.borrowerRef} />
    {mapping.role === 'loans' && <>
      <fieldset className="conventions"><legend>No recorded return</legend>
        {([['blank', 'Blank field'], ['null', 'Null flag'], ['zeroDate', 'All-zero date']] as const).map(([name, label]) =>
          <label className="check" key={name}><input type="checkbox" checked={mapping.noRecordedReturn[name]}
            onChange={(event) => setup.setMapping({ ...mapping, noRecordedReturn: { ...mapping.noRecordedReturn, [name]: event.target.checked } })} />{label}</label>)}
      </fieldset>
      {hasCharacterDates ? <div className="policy">
        <label>Character date format<select value={activePolicy?.format ?? ''} onChange={(event) => setPolicy(event.target.value)}>
          <option value="">Choose date format</option>{formats.map((format) => <option key={format}>{format}</option>)}
        </select></label>
        {activePolicy && 'centuryPivot' in activePolicy && <label>Two-digit year pivot<input type="number" min={centuryPivotRange.min} max={centuryPivotRange.max} step={1} required value={Number.isFinite(activePolicy.centuryPivot) ? activePolicy.centuryPivot : ''}
          onChange={(event) => setup.setMapping({ ...mapping, characterDatePolicy: { ...activePolicy, centuryPivot: event.target.valueAsNumber } })} /></label>}
        {policyEvidence ? <div className="policy-preview">
          <p><strong>{policyEvidence.invalidDates[0]} invalid</strong> day-first · <strong>{policyEvidence.invalidDates[1]} invalid</strong> month-first</p>
          <p>{policyEvidence.differingRows.length ? `Membership differs for ${policyEvidence.differingRows.map((row) => row.loanId || `record ${row.ordinal}`).join(', ')}.` : 'No membership changes between these policies.'}</p>
        </div> : <p className="muted">Set the control and cutover dates on the report step to compare date policies.</p>}
      </div> : <p className="muted">DBF dates are stored as YYYYMMDD.</p>}
    </>}
    {samples.length > 0 && <div className="table-scroll"><table><caption>Source value preview</caption>
      <thead><tr><th>Sample</th><th>Record / field</th><th>Value</th><th>Bytes</th></tr></thead>
      <tbody>{samples.map(({ label, row, value }) => <tr key={label}>
        <th scope="row">{label}</th><td><code>{row.ordinal} / {value.locator.field}</code></td>
        <td>{value.value ?? stateLabels[value.state] ?? value.state}</td>
        <td><code>{hex(value.locator.byteRange.start)} + {value.locator.byteRange.length}</code></td>
      </tr>)}</tbody>
    </table></div>}
  </article>;
}

export function MappingPanel({ setup }: { setup: Setup }) {
  return <>
    <div className="section-heading"><div><h2>Map source fields</h2><p>Review decoded values and the source bytes that produced them.</p></div></div>
    {tableRoles.map((role) => {
      const mapping = setup.mappings[role];
      const source = setup.slots[role].result?.adapter;
      return mapping && source ? <MappingCard key={role} setup={setup} source={source} mapping={mapping} /> : null;
    })}
    {setup.problems.length > 0 && <ul className="guidance">{setup.problems.map((problem, index) => <li key={index}>{problem}</li>)}</ul>}
    <div className="actions"><button className="secondary" onClick={() => setup.setStage('sources')}>Back to archive</button>
      <button className="primary" onClick={setup.confirmMappings} disabled={setup.problems.length > 0}>Confirm mappings</button>
    </div>
  </>;
}
