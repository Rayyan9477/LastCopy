import { validDate } from '../evidence/control-lines.ts';
import { isEnum, isObject, requireValue } from '../persistence/validation.ts';
import { decisionEvidence } from './decision-dependencies.ts';
import { inScope, openAt } from './review-rules.ts';
import type { Decision, IssueSeed, Journal, ReviewBase, RowKey } from './review-types.ts';

function requiredReviewText(value: unknown, label: string, max: number) {
  const cleaned = typeof value === 'string' ? value.trim() : '';
  if (!cleaned || cleaned.length > max) throw new Error(label + ' is required and must be within ' + max + ' characters.');
  return cleaned;
}

export function validateEvidenceRecordFields(value: unknown) {
  requireValue(isObject(value) && value.independence === 'system-independent', 'Invalid independent evidence record.');
  const subject = requiredReviewText(value.subject, 'Evidence subject', 100);
  requireValue(typeof value.checkedOn === 'string' && validDate(value.checkedOn), 'Enter the date the evidence was checked.');
  requireValue(value.kind === 'shelf-check' ? isEnum(value.result, ['present', 'absent'])
    : value.kind === 'borrower-confirmation' && isEnum(value.result, ['confirmed-out', 'confirmed-returned']),
  'Choose a valid evidence result.');
  if (value.kind === 'borrower-confirmation') {
    requireValue((value.confirmedItem === undefined || (typeof value.confirmedItem === 'string' && value.confirmedItem.trim()))
      && (value.confirmedIssueDate === undefined || (typeof value.confirmedIssueDate === 'string'
        && validDate(value.confirmedIssueDate) && value.confirmedIssueDate <= value.checkedOn)),
    'Use a known item code and a valid issue date on or before the observation.');
  }
  return { subject, actor: requiredReviewText(value.actor, 'Reviewer', 100),
    note: requiredReviewText(value.note, 'Observation', 1000) };
}

export function validatePolicyRecordFields(value: unknown) {
  requireValue(isObject(value) && value.kind === 'exclude-unreferenced-deleted', 'Invalid exclusion policy record.');
  return { kind: value.kind, actor: requiredReviewText(value.actor, 'Reviewer', 100),
    rationale: requiredReviewText(value.rationale, 'Rationale', 1000) } as const;
}

export function validateDecisionRecordFields(decision: Pick<Decision, 'actor' | 'rationale' | 'nextAction' | 'outcomes' | 'recordedAt'>) {
  const limits = [['Reviewer', decision.actor, 100], ['Rationale', decision.rationale, 1000]] as const;
  for (const [label, text, limit] of limits) {
    if (!text.trim() || text.length > limit) throw new Error(label + ' is required and must be within ' + limit + ' characters.');
  }
  const hasHold = decision.outcomes.some(({ outcome }) => outcome === 'hold');
  if ((hasHold || decision.nextAction !== undefined)
      && (!decision.nextAction?.trim() || decision.nextAction.length > 400)) {
    throw new Error('Next action is required and must be within 400 characters.');
  }
  const time = decision.recordedAt;
  if (!validDate(time.slice(0, 10)) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/u.test(time)
      || !Number.isFinite(Date.parse(time))) throw new Error('Invalid decision timestamp.');
  if (decision.outcomes.some(({ item }) => item !== undefined && !item.trim())) throw new Error('An explicitly selected item cannot be blank.');
  if (decision.outcomes.some(({ outcome, closedByEvidence }) => closedByEvidence !== undefined
      && (closedByEvidence !== true || outcome !== 'accept-historical'))) {
    throw new Error('An evidence closure must be a historical outcome.');
  }
}

export function validateDecision(
  base: ReviewBase, journal: Journal, issue: IssueSeed, draft: Pick<Decision, 'outcomes' | 'citations'>,
  eligible: ReadonlySet<RowKey>, allowEquivalentLines = false,
) {
  const rowKeys = new Set(draft.outcomes.map(({ key }) => key));
  const cites = draft.citations;
  const accepted = draft.outcomes.filter(({ outcome }) => outcome === 'accept-open' || outcome === 'accept-historical');
  if (!cites.length) throw new Error('Select at least one evidence citation.');
  for (const citation of cites) {
    if (citation.kind === 'policy') {
      if (issue.role !== 'catalogue' || issue.code !== 'DELETED_ROW'
          || !journal.policies.some(({ id }) => id === citation.id)
          || !issue.rows.every((key) => eligible.has(key)) || draft.outcomes.some(({ outcome }) => outcome !== 'exclude')) {
        throw new Error('The policy does not apply to these rows.');
      }
    } else if (!(allowEquivalentLines && citation.kind === 'line') && !decisionEvidence(base, journal, citation)) {
      throw new Error(citation.kind === 'memo' ? 'Confirm the cited memo pairing first.' : 'A citation is no longer available.');
    }
  }
  const evidenceIds = new Set(cites.flatMap((citation) => citation.kind === 'evidence' ? [citation.id] : []));
  const independent = journal.evidence.filter(({ id }) => evidenceIds.has(id));
  if (issue.role === 'report') {
    if (draft.outcomes.length || (issue.code !== 'NOT_ON_REPORT' && issue.code !== 'ATTRIBUTE_MISMATCH')
        || !independent.some((entry) => entry.kind === 'borrower-confirmation' && entry.subject === issue.subject
          && entry.result === 'confirmed-out' && entry.checkedOn >= base.prepared.scope.controlDate
          && (issue.code === 'NOT_ON_REPORT' || issue.rows.some((key, index) => {
            const row = base.rowIndex.get(key);
            return !!entry.confirmedItem && !!entry.confirmedIssueDate && entry.confirmedItem === issue.effectiveItems?.[index]
              && entry.confirmedIssueDate === row?.issueDate;
          })))) {
      throw new Error('Explaining a comparison difference requires independent evidence tied to that loan.');
    }
  } else if (rowKeys.size !== issue.rows.length || draft.outcomes.length !== issue.rows.length || issue.rows.some((key) => !rowKeys.has(key))) {
    throw new Error('Record an outcome for each affected physical row.');
  }
  if (issue.code === 'DUPLICATE_LOAN_ID' && accepted.length > 1) throw new Error('Select at most one physical row for this loan ID.');
  if (issue.code === 'ROW_OVERRIDE' && accepted.length) {
    const priorOverride = journal.decisions.some((entry) => entry.code === issue.code && entry.role === issue.role
      && entry.subject === issue.subject && entry.outcomes.some(({ outcome }) => outcome === 'hold' || outcome === 'exclude'));
    if (!priorOverride || accepted.some(({ closedByEvidence }) => closedByEvidence)) {
      throw new Error('Return an existing hold or exclusion to the source-derived disposition.');
    }
  }
  for (const outcome of draft.outcomes) {
    if (!['accept-open', 'accept-historical', 'exclude', 'hold'].includes(outcome.outcome)) throw new Error('Invalid disposition.');
    if (outcome.item && (!accepted.includes(outcome) || issue.code !== 'ITEM_ALIAS'
        || !base.rows.some((row) => row.role === 'catalogue' && row.item === outcome.item && row.deleted === false
          && !row.beyondDeclared && inScope(base, row)))) {
      throw new Error('Select an active catalogue code for the alias.');
    }
  }
  for (const outcome of accepted) {
    const row = base.rowIndex.get(outcome.key);
    if (!row) throw new Error('The physical row is no longer available.');
    const item = outcome.item ?? row.item;
    const closure = independent.some((entry) => (!row.issueDate || entry.checkedOn >= row.issueDate) && ((entry.kind === 'shelf-check' && entry.subject === item && entry.result === 'present')
      || (entry.kind === 'borrower-confirmation' && entry.subject === row.id && entry.result === 'confirmed-returned')));
    const outstanding = independent.some((entry) => entry.kind === 'borrower-confirmation' && entry.subject === row.id
      && entry.result === 'confirmed-out' && (!row.issueDate || entry.checkedOn >= row.issueDate));
    const unresolvedFields = row.missing.filter((field) =>
      !(field === 'borrower' && row.borrowerBlank) && !(field === 'branch' && row.role === 'catalogue' && row.catalogueBranchMissing));
    if (unresolvedFields.length || row.deleted === null) throw new Error('Resolve unknown source fields before accepting this row.');
    if (issue.code === 'ITEM_ALIAS' && !outcome.item) throw new Error('Choose the catalogue item code for the alias.');
    if (issue.code === 'ORPHAN_LOAN' && !(outcome.outcome === 'accept-historical' ? closure : outstanding)) {
      throw new Error('An orphan needs a cited shelf check or borrower confirmation to be accepted.');
    }
    const finalOpen = openAt(row, base.prepared.scope.cutoverDate);
    if (outcome.closedByEvidence && (row.role !== 'loans' || outcome.outcome !== 'accept-historical' || !closure || row.returnDate)) {
      throw new Error('Use evidence closure only with a relevant return confirmation and no recorded return date.');
    }
    if (row.role === 'loans' && !outcome.closedByEvidence && (outcome.outcome === 'accept-open') !== finalOpen) {
      throw new Error('The requested outcome conflicts with the mapped cutover dates. Review the dates or choose an evidence closure.');
    }
    if (row.role === 'loans' && issue.code === 'DATE_IMPLAUSIBLE') throw new Error('Correct the implausible source dates before acceptance.');
  }
}
