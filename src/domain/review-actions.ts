import { decisionHead, dependencySnapshot } from './decision-dependencies.ts';
import { digest, sha256 } from './digests.ts';
import { validateDecision, validateDecisionRecordFields, validateEvidenceRecordFields, validatePolicyRecordFields } from './decision-validation.ts';
import { canOverrideRow, reconcile } from './reconcile.ts';
import { inScope, issueIdentity, overrideSeed, unreferencedDeleted } from './review-rules.ts';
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

async function makeDecision(base: ReviewBase, journal: Journal, issue: IssueSeed, draft: DecisionDraft, now: string) {
  const eligible = unreferencedDeleted(base);
  validateDecision(base, journal, issue, draft, eligible);
  const cites = structuredClone(draft.citations);
  const issueKey = await issueIdentity(issue);
  const snapshot = dependencySnapshot(base, journal, issue, draft.outcomes, cites, eligible);
  const data = {
    issueKey, code: issue.code, role: issue.role, subject: issue.subject, basisDigest: base.basisDigest,
    dependencyDigest: await sha256(new TextEncoder().encode(snapshot)), dependencySnapshot: snapshot,
    outcomes: structuredClone(draft.outcomes), citations: cites,
    actor: draft.actor.trim(), rationale: draft.rationale.trim(),
    nextAction: draft.outcomes.some(({ outcome }) => outcome === 'hold') ? draft.nextAction?.trim() : undefined,
    supersedes: journal.decisions.findLast((decision) => decision.issueKey === issueKey)?.id,
    recordedAt: now,
  };
  validateDecisionRecordFields(data);
  return { ...data, id: await digest(data) } satisfies Decision;
}

export async function appendDecision(base: ReviewBase, journal: Journal, expected: ReviewVersion, draft: DecisionDraft, now = new Date().toISOString()): Promise<Journal> {
  await requireCurrent(base, journal, expected);
  const current = await reconcile(base, journal);
  const override = draft.override && base.rowIndex.get(draft.override);
  if (draft.override && (!override || !canOverrideRow(base, current, override.key))) {
    throw new Error('Resolve this row through its existing issues before changing its disposition.');
  }
  const issue = override ? overrideSeed(override) : current.issues.find(
    ({ key, state }) => key === draft.issueKey && state !== 'info' && state !== 'retired',
  );
  if (!issue || issue.code === 'MEMO_PAIRING_UNVERIFIED') throw new Error('This issue is unavailable for a decision.');
  if (draft.override && await issueIdentity(issue) !== draft.issueKey) throw new Error('The row override no longer matches.');
  const decision = await makeDecision(base, journal, issue, draft, now);
  return { ...journal, decisions: [...journal.decisions, decision] };
}

export async function appendPolicy(base: ReviewBase, journal: Journal, expected: ReviewVersion, draft: Authored, now = new Date().toISOString()): Promise<Journal> {
  await requireCurrent(base, journal, expected);
  const values = validatePolicyRecordFields({ kind: 'exclude-unreferenced-deleted', actor: draft.actor, rationale: draft.rationale });
  const current = await reconcile(base, journal);
  const eligible = unreferencedDeleted(base);
  const reviewedRows = new Set(journal.decisions.flatMap(({ outcomes }) => outcomes.map(({ key }) => key)));
  const issues = current.issues.filter((issue) => issue.code === 'DELETED_ROW' && issue.role === 'catalogue'
    && issue.state === 'open' && !issue.decision && issue.rows.every((key) => eligible.has(key) && !reviewedRows.has(key)));
  if (!issues.length) throw new Error('No unreviewed, unreferenced deleted catalogue rows are available for this policy.');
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
  const draftRecord = { ...draft, independence: 'system-independent' as const };
  const fields = validateEvidenceRecordFields(draftRecord);
  if (!base.rows.some((row) => inScope(base, row) && (draft.kind === 'shelf-check' ? row.item === fields.subject : row.id === fields.subject && row.role === 'loans'))) {
    throw new Error('Use an item code or loan ID from this case.');
  }
  const payload = { ...draftRecord, ...fields };
  if (draft.kind === 'borrower-confirmation' && draft.confirmedItem
      && !base.rows.some((row) => inScope(base, row) && row.role === 'catalogue' && row.item === draft.confirmedItem)) {
    throw new Error('Use a known item code and a valid issue date on or before the observation.');
  }
  const record: IndependentEvidence = { ...payload, id: await digest(payload) };
  if (journal.evidence.some(({ id }) => id === record.id)) throw new Error('This evidence has already been recorded.');
  return { ...journal, evidence: [...journal.evidence, record] };
}


