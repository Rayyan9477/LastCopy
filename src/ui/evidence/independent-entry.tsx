import { useState } from 'react';
import type { EvidenceDraft, IndependentEvidence } from '../../domain/review-types.ts';

export function IndependentEntry({ actor, evidence, submit, busy }: {
  actor: string; evidence: IndependentEvidence[]; submit: (draft: EvidenceDraft) => void; busy: boolean;
}) {
  const [kind, setKind] = useState<EvidenceDraft['kind']>('shelf-check');
  return <details className="review-drawer">
    <summary>Independent evidence <span className="muted">({evidence.length})</span></summary>
    <form className="review-form" onSubmit={(event) => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      const result = String(values.get('result'));
      const fields = { actor, subject: String(values.get('subject')), checkedOn: String(values.get('checkedOn')), note: String(values.get('note')) };
      submit(kind === 'shelf-check'
        ? { ...fields, kind, result: result === 'present' ? 'present' : 'absent' }
        : { ...fields, kind, result: result === 'confirmed-out' ? 'confirmed-out' : 'confirmed-returned',
            confirmedItem: String(values.get('confirmedItem') || '').trim() || undefined,
            confirmedIssueDate: String(values.get('confirmedIssueDate') || '') || undefined });
    }}>
      <div className="field-grid">
        <label>Evidence type<select value={kind} onChange={(event) => setKind(event.target.value as EvidenceDraft['kind'])}>
          <option value="shelf-check">Shelf check</option><option value="borrower-confirmation">Borrower confirmation</option>
        </select></label>
        <label>{kind === 'shelf-check' ? 'Item code' : 'Loan ID'}<input name="subject" required maxLength={100} /></label>
        <label>Checked on<input type="date" name="checkedOn" required /></label>
        <label>Result<select key={kind} name="result">
          {kind === 'shelf-check' ? <><option value="present">Present on shelf</option><option value="absent">Absent from shelf</option></>
            : <><option value="confirmed-out">Confirmed still out</option><option value="confirmed-returned">Confirmed returned</option></>}
        </select></label>
      </div>
      {kind === 'borrower-confirmation' && <details><summary>Confirm item and issue date for a report correction</summary>
        <div className="field-grid"><label>Confirmed item code<input name="confirmedItem" maxLength={100} /></label>
          <label>Confirmed issue date<input type="date" name="confirmedIssueDate" /></label></div>
      </details>}
      <label>Observation<textarea name="note" required maxLength={1000} rows={2} /></label>
      <button type="submit" className="secondary" disabled={busy}>Record independent evidence</button>
    </form>
    {!!evidence.length && <ul className="evidence-index">{evidence.map((item) => <li key={item.id}>
      <strong>{item.subject} · {item.result.replaceAll('-', ' ')}</strong><br />{item.checkedOn} · {item.actor} · {item.note}
    </li>)}</ul>}
  </details>;
}

