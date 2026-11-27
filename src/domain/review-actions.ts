import { decisionEvidence, decisionHead, dependencySnapshot } from './decision-dependencies.ts';
import { digest, sha256 } from './digests.ts';
import { reconcile } from './reconcile.ts';
import { inScope, issueIdentity, openAt, overrideSeed, unreferencedDeleted } from './review-rules.ts';
import { validDate } from '../evidence/control-lines.ts';
import type { Citation, Decision, EvidenceDraft, IndependentEvidence, IssueSeed, Journal, ReviewBase, RowDecision, RowKey } from './review-types.ts';

export interface ReviewVersion { basisDigest: string; decisionSetDigest: string }
interface Authored { actor: string; rationale: string }
export interface DecisionDraft extends Authored {
  issueKey: string;
  outcomes: RowDecision[];
  citations: Citation[];
  nextAction?: string;
  override?: RowKey;
}

async function requireCurrent(base: ReviewBase, journal: Journal, expected: ReviewVersion) {
  if (base.basisDigest !== expected.basisDigest || await decisionHead(base, journal) !== expected.decisionSetDigest) {
    throw new Error('The review basis or decision history changed. Preview again before committing.');
  }
}
function required(value: string, label: string, max: number) {
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > max) throw new Error(label + ' is required and must be within ' + max + ' characters.');
  return cleaned;
}

async function makeDecision(base: ReviewBase, journal: Journal, issue: IssueSeed, draft: DecisionDraft, now: string) {
  const rowKeys = new Set(draft.outcomes.map(({ key }) => key));
  const cites = structuredClone(draft.citations);
  const eligible = unreferencedDeleted(base);
  const accepted = draft.outcomes.filter(({ outcome }) => outcome === 'accept-open' || outcome === 'accept-historical');
  if (!cites.length) throw new Error('Select at least one evidence citation.');
  for (const citation of cites) {
    if (citation.kind === 'policy') {
      if (!journal.policies.some(({ id }) => id === citation.id) || !issue.rows.every((key) => eligible.has(key))) {
        throw new Error('The policy does not apply to these rows.');
      }
    } else if (!decisionEvidence(base, journal, citation)) {
      throw new Error(citation.kind === 'memo' ? 'MEMO_PAIRING_UNVERIFIED: Confirm the cited memo pairing first.' : 'A citation is no longer available.');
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
  if (issue.code === 'ROW_OVERRIDE' && accepted.length) throw new Error('A row override can hold or exclude a row.');
  for (const outcome of draft.outcomes) {
    if (!['accept-open', 'accept-historical', 'exclude', 'hold'].includes(outcome.outcome)) throw new Error('Invalid disposition.');
    if (outcome.item && (!accepted.includes(outcome) || issue.code !== 'ITEM_ALIAS'
        || !base.rows.some((row) => row.role === 'catalogue' && row.item === outcome.item && row.deleted === false
          && !row.beyondDeclared && !row.missing.length && inScope(base, row)))) {
      throw new Error('Select an active catalogue code for the alias.');
    }
  }
  for (const outcome of accepted) {
    const row = base.rowIndex.get(outcome.key)!;
    const item = outcome.item ?? row.item;
    const closure = independent.some((entry) => (!row.issueDate || entry.checkedOn >= row.issueDate) && ((entry.kind === 'shelf-check' && entry.subject === item && entry.result === 'present')
      || (entry.kind === 'borrower-confirmation' && entry.subject === row.id && entry.result === 'confirmed-returned')));
    const outstanding = independent.some((entry) => entry.kind === 'borrower-confirmation' && entry.subject === row.id
      && entry.result === 'confirmed-out' && (!row.issueDate || entry.checkedOn >= row.issueDate));
    if (row.missing.length || row.deleted === null) throw new Error('Resolve unknown source fields before accepting this row.');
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
  const issueKey = await issueIdentity(issue);
  const snapshot = dependencySnapshot(base, journal, issue, draft.outcomes, cites, eligible);
  const data = {
    issueKey, code: issue.code, role: issue.role, subject: issue.subject, basisDigest: base.basisDigest,
    dependencyDigest: await sha256(new TextEncoder().encode(snapshot)), dependencySnapshot: snapshot,
    outcomes: structuredClone(draft.outcomes), citations: cites,
    actor: required(draft.actor, 'Reviewer', 100), rationale: required(draft.rationale, 'Rationale', 1000),
    nextAction: draft.outcomes.some(({ outcome }) => outcome === 'hold') ? required(draft.nextAction ?? '', 'Next action', 400) : undefined,
    supersedes: journal.decisions.findLast((decision) => decision.issueKey === issueKey)?.id,
    recordedAt: now,
  };
  return { ...data, id: await digest(data) } satisfies Decision;
}

export async function appendDecision(base: ReviewBase, journal: Journal, expected: ReviewVersion, draft: DecisionDraft, now = new Date().toISOString()): Promise<Journal> {
  await requireCurrent(base, journal, expected);
  const override = draft.override && base.rowIndex.get(draft.override);
  const issue = override && inScope(base, override) ? overrideSeed(override) : (await reconcile(base, journal)).issues.find(
    ({ key, state }) => key === draft.issueKey && state !== 'info' && state !== 'retired',
  );
  if (!issue || issue.code === 'MEMO_PAIRING_UNVERIFIED') throw new Error('This issue is unavailable for a decision.');
  if (draft.override && await issueIdentity(issue) !== draft.issueKey) throw new Error('The row override no longer matches.');
  const decision = await makeDecision(base, journal, issue, draft, now);
  return { ...journal, decisions: [...journal.decisions, decision] };
}

export async function appendPolicy(base: ReviewBase, journal: Journal, expected: ReviewVersion, draft: Authored, now = new Date().toISOString()): Promise<Journal> {
  await requireCurrent(base, journal, expected);
  const values = { kind: 'exclude-unreferenced-deleted' as const, actor: required(draft.actor, 'Reviewer', 100),
    rationale: required(draft.rationale, 'Rationale', 1000) };
  const current = await reconcile(base, journal);
  const eligible = unreferencedDeleted(base);
  const issues = current.issues.filter((issue) => issue.code === 'DELETED_ROW' && issue.role === 'catalogue'
    && issue.state !== 'resolved' && issue.rows.every((key) => eligible.has(key)));
  if (!issues.length) throw new Error('No unreferenced deleted catalogue rows are available for this policy.');
  const policy = { ...values, id: await digest({ ...values, now, previous: expected.decisionSetDigest }) };
  const updated = { ...journal, policies: [...journal.policies, policy] };
  const decisions = await Promise.all(issues.map((issue) => makeDecision(base, updated, issue, {
    ...draft, issueKey: issue.key, outcomes: issue.rows.map((key) => ({ key, outcome: 'exclude' })),
    citations: [{ kind: 'policy', id: policy.id }],
  }, now)));
  return { ...updated, decisions: [...journal.decisions, ...decisions] };
}

export async function appendEvidence(base: ReviewBase, journal: Journal, expected: ReviewVersion, draft: EvidenceDraft): Promise<Journal> {
  await requireCurrent(base, journal, expected);
  const subject = required(draft.subject, 'Evidence subject', 100);
  if (!base.rows.some((row) => inScope(base, row) && (draft.kind === 'shelf-check' ? row.item === subject : row.id === subject && row.role === 'loans'))) {
    throw new Error('Use an item code or loan ID from this case.');
  }
  if (!validDate(draft.checkedOn)) throw new Error('Enter the date the evidence was checked.');
  if (draft.kind === 'shelf-check' ? !['present', 'absent'].includes(draft.result)
    : draft.kind !== 'borrower-confirmation' || !['confirmed-out', 'confirmed-returned'].includes(draft.result)) {
    throw new Error('Choose a valid evidence result.');
  }
  if (draft.kind === 'borrower-confirmation' && ((draft.confirmedItem && !base.rows.some((row) => inScope(base, row) && row.role === 'catalogue' && row.item === draft.confirmedItem)) || (draft.confirmedIssueDate && (!validDate(draft.confirmedIssueDate) || draft.confirmedIssueDate > draft.checkedOn)))) {
    throw new Error('Use a known item code and a valid issue date on or before the observation.');
  }
  const payload = { ...draft, subject, actor: required(draft.actor, 'Reviewer', 100),
    note: required(draft.note, 'Observation', 1000), independence: 'system-independent' as const };
  const record: IndependentEvidence = { ...payload, id: await digest(payload) };
  if (journal.evidence.some(({ id }) => id === record.id)) throw new Error('This evidence has already been recorded.');
  return { ...journal, evidence: [...journal.evidence, record] };
}


