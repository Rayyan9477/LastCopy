import { useState } from 'react';
import type { DecisionDraft } from '../../domain/review-actions.ts';
import { openAt } from '../../domain/review-rules.ts';
import type { Citation, IndependentEvidence, Issue, Outcome, ReviewBase, RowDecision, RowKey } from '../../domain/review-types.ts';
import type { ControlLine } from '../../evidence/control-lines.ts';
import { rowLabel } from './issue-evidence.tsx';

export function DecisionForm({ base, issue, lines, evidence, actor, allowSubmit, preview }: {
  base: ReviewBase; issue: Issue; lines: ControlLine[]; evidence: IndependentEvidence[]; actor: string;
  allowSubmit: boolean; preview: (draft: DecisionDraft) => void;
}) {
  const comparison = issue.role === 'report';
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>(() => Object.fromEntries(
    issue.decision?.outcomes.map(({ key, outcome }) => [key, outcome]) ?? issue.rows.map((key) => [key, 'hold']),
  ));
  const [candidate, setCandidate] = useState(issue.decision?.outcomes[0]?.item
    ?? (issue.candidate ? base.rowIndex.get(issue.candidate)?.id : undefined) ?? '');
  const hold = !comparison && Object.values(outcomes).includes('hold');
  const alias = issue.code === 'ITEM_ALIAS';
  const allowExplanation = issue.code === 'NOT_ON_REPORT' || issue.code === 'ATTRIBUTE_MISMATCH';
  const authorable = !issue.info && issue.state !== 'retired' && (!comparison || allowExplanation) && issue.code !== 'MEMO_PAIRING_UNVERIFIED';
  const primary = issue.rows.map((key) => base.rowIndex.get(key)!);
  const potential = new Set([...issue.rows, ...(issue.candidate ? [issue.candidate] : [])]);
  const relatedLoanIds = new Set(lines.flatMap((line) => line.kind === 'loan' ? [line.loanId] : []));
  const itemCodes = new Set(primary.map((row) => row.item));
  for (const row of base.rows) {
    if ((row.role === 'loans' && row.id && relatedLoanIds.has(row.id)) || (row.deleted && itemCodes.has(row.item))) potential.add(row.key);
  }
  const relevantEvidence = evidence.filter((entry) => entry.subject === issue.subject
    || primary.some((row) => row.id === entry.subject || row.item === entry.subject));
  const evidenceRows = [...potential].map((key) => base.rowIndex.get(key)!);
  const matchable = issue.rows.length === 1 && base.prepared.scopeComparison === 'equal' && base.lines.some(({ kind }) => kind === 'loan')
    && primary[0].role === 'loans' && primary[0].id && !lines.some((line) => line.kind === 'loan' && line.loanId === primary[0].id);
  if (!authorable) return null;
  return <form className="review-form" onSubmit={(event) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const selectedOutcomes: RowDecision[] = issue.rows.map((key) => ({
      key, outcome: outcomes[key],
      item: alias && outcomes[key].startsWith('accept') ? candidate : undefined,
      closedByEvidence: outcomes[key] === 'accept-historical' && values.has('closure-' + key) ? true : undefined,
    }));
    const citations: Citation[] = [
      ...values.getAll('row').map((key) => ({ kind: 'row' as const, key: String(key) as RowKey })),
      ...values.getAll('memo').map((key) => ({ kind: 'memo' as const, key: String(key) as RowKey })),
      ...values.getAll('line').map((id) => ({ kind: 'line' as const, id: String(id) })),
      ...values.getAll('evidence').map((id) => ({ kind: 'evidence' as const, id: String(id) })),
      ...(values.has('absence') ? [{ kind: 'report-absence' as const, loanId: String(primary[0].id) }] : []),
    ];
    preview({ actor, issueKey: issue.key, outcomes: comparison ? [] : selectedOutcomes, citations, rationale: String(values.get('rationale')),
      nextAction: hold ? String(values.get('nextAction')) : undefined, override: issue.code === 'ROW_OVERRIDE' ? issue.rows[0] : undefined });
  }}>
    <h3>{comparison ? 'Explain difference' : 'Record decision'}</h3>
    {primary.map((row) => {
      if (comparison) return null;
      const atCutover = openAt(row, base.prepared.scope.cutoverDate);
      return <div key={row.key}>
        <label>{rowLabel(row.key)} outcome<select className="decision-outcome" value={outcomes[row.key]} onChange={(event) => {
          const choice = event.target.value as Outcome;
          setOutcomes((previous) => ({ ...previous, [row.key]: choice }));
        }}>
          <option value="hold">Hold for follow-up</option>
          {issue.code !== 'ROW_OVERRIDE' && <>
            {(row.role === 'catalogue' || atCutover) && <option value="accept-open">{row.role === 'catalogue' ? 'Accept catalogue record' : 'Accept open loan'}</option>}
            {row.role === 'loans' && (!atCutover || issue.code === 'ORPHAN_LOAN') && <option value="accept-historical">Accept as historical</option>}
          </>}
          <option value="exclude">Exclude from live register</option>
        </select></label>
        {outcomes[row.key] === 'accept-historical' && atCutover && <label className="citation"><input type="checkbox" name={'closure-' + row.key} required
          defaultChecked={issue.decision?.outcomes.some(({ key, closedByEvidence }) => key === row.key && closedByEvidence)} /> Close by independent evidence</label>}
      </div>;
    })}
    {alias && issue.rows.some((key) => outcomes[key].startsWith('accept')) && <label>Catalogue item<select required value={candidate} onChange={(event) => setCandidate(event.target.value)}>
      <option value="">Select an item</option>
      {base.rows.filter((row) => row.role === 'catalogue' && row.branch === base.prepared.scope.branch && row.deleted === false && !row.beyondDeclared && !row.missing.length)
        .map((row) => <option value={row.item} key={row.key}>{row.item} {row.label}</option>)}
    </select></label>}
    <fieldset className="citations"><legend>Citations</legend>
      {evidenceRows.map((row) => <div key={row.key}>
        <label className="citation"><input type="checkbox" name="row" value={row.key} defaultChecked={!comparison && (issue.decision
          ? issue.decision.citations.some((entry) => entry.kind === 'row' && entry.key === row.key) : true)} /> {rowLabel(row.key)} · {row.id || 'Unknown ID'}</label>
        {row.memo?.text && <label className="citation"><input type="checkbox" name="memo" value={row.key}
          defaultChecked={issue.decision?.citations.some((entry) => entry.kind === 'memo' && entry.key === row.key)} /> Memo for {rowLabel(row.key)}
          {base.prepared.sources.find(({ role }) => role === row.role)?.memo?.state !== 'confirmed' && ' · pairing needs confirmation'}</label>}
      </div>)}
      {lines.map((line) => <label className="citation" key={line.id}><input type="checkbox" name="line" value={line.id}
        defaultChecked={issue.decision ? issue.decision.citations.some((entry) => entry.kind === 'line' && entry.id === line.id) : lines.length === 1 && base.prepared.scopeComparison === 'equal'} />
        Report {line.kind === 'loan' ? line.loanId + ' · ' + line.item : 'total'} · p. {line.page}</label>)}
      {matchable && <label className="citation"><input type="checkbox" name="absence" defaultChecked={issue.decision?.citations.some((entry) => entry.kind === 'report-absence')} />
        Loan ID absent from confirmed report</label>}
      {relevantEvidence.map((entry) => <label className="citation" key={entry.id}><input type="checkbox" name="evidence" value={entry.id}
        defaultChecked={issue.decision?.citations.some((citation) => citation.kind === 'evidence' && citation.id === entry.id)} />
        {entry.subject} · {entry.result.replaceAll('-', ' ')} · {entry.checkedOn}</label>)}
      {comparison && !relevantEvidence.length && <p className="muted">Record independent evidence for this loan to explain the difference.</p>}
    </fieldset>
    <label>Rationale<textarea name="rationale" defaultValue={issue.decision?.rationale} required maxLength={1000} rows={2} /></label>
    {hold && <label>Next action<input name="nextAction" defaultValue={issue.decision?.nextAction} required maxLength={400} /></label>}
    <button type="submit" className="secondary" disabled={!allowSubmit || (comparison && !relevantEvidence.length)}>Preview decision</button>
  </form>;
}


