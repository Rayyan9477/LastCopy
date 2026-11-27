import { readFileSync } from 'node:fs';
import { adaptDbf } from '../../src/formats/adapter.ts';
import type { TableRole } from '../../src/formats/types.ts';
import { confirmControlLine } from '../../src/evidence/control-lines.ts';
import { readReport } from '../../src/evidence/report.ts';
import { prepareComparison } from '../../src/domain/setup.ts';
import type { PreparedSource } from '../../src/domain/setup.ts';
import { createReviewBase } from '../../src/domain/review-base.ts';
import { appendDecision, appendEvidence, appendPolicy } from '../../src/domain/review-actions.ts';
import type { DecisionDraft } from '../../src/domain/review-actions.ts';
import { reconcile } from '../../src/domain/reconcile.ts';
import { issueIdentity, overrideSeed } from '../../src/domain/review-rules.ts';
import { digest, sha256 } from '../../src/domain/digests.ts';
import { emptyJournal } from '../../src/domain/review-types.ts';
import type { Citation, IssueCode, Journal, ReviewBase, RowDecision } from '../../src/domain/review-types.ts';

const root = new URL('../../fixtures/', import.meta.url);
const read = (path: string) => new Uint8Array(readFileSync(new URL(path, root)));
const gold = 'golden/cedar-street';
export const actor = 'Fixture reviewer';
const now = '2026-04-21T09:00:00.000Z';
type Variant = 'V1' | 'V2-O2' | 'V3' | 'V4' | 'V5' | 'N2b' | 'N5' | 'N4b';

export async function fixture(profile: 'a' | 'b' = 'a', variant?: Variant, options: {
  monthFirst?: boolean; displayMapping?: boolean; noReport?: boolean; confirmPairing?: boolean; aggregate?: boolean;
} = {}) {
  const branch = 'MAIN';
  const controlDate = '2026-04-18';
  const cutoverDate = variant === 'V3' ? '2026-05-02' : variant === 'V2-O2' ? '2026-05-31' : controlDate;
  const paths = ['V2-O2', 'V3', 'V5', 'N2b', 'N5', 'N4b'];
  const loanDir = variant && paths.includes(variant) ? (variant.startsWith('N') ? 'negative/' : 'variants/') + variant : gold;
  const role = async (tableRole: TableRole, name: string) => {
    const source = tableRole === 'loans' ? loanDir : gold;
    const bytes = read(source + '/profile-' + profile + '/' + name + '.DBF');
    const memoKind = profile === 'a' ? 'dbt' : 'fpt';
    const memoSource = tableRole === 'loans' && variant && variant !== 'V5' ? loanDir : gold;
    const memoBytes = read(memoSource + '/profile-' + profile + '/' + name + '.' + memoKind.toUpperCase());
    return adaptDbf({ bytes, role: tableRole, sourceSha256: await sha256(bytes),
      memo: { kind: memoKind, bytes: memoBytes, sourceSha256: await sha256(memoBytes) } });
  };
  const catalogue = await role('catalogue', 'TOOLS');
  const loans = await role('loans', 'LOANS');
  const schemaFingerprint = 'fixture-schema';
  const source = { schemaFingerprint, codePage: profile === 'a' ? 'cp850' : 'windows-1252' };
  const confirmedMemo = loans.rows[6]?.fields.find((field) => field.memo)?.memo;
  const sources: [PreparedSource, PreparedSource] = [
    { role: 'catalogue', sha256: catalogue.sourceSha256, schemaFingerprint, mapping: { ...source, role: 'catalogue',
      fields: { itemCode: 'TOOLNO', branch: 'BRANCH', displayLabel: options.displayMapping ? undefined : 'DESCR' } } },
    { role: 'loans', sha256: loans.sourceSha256, schemaFingerprint, mapping: { ...source, role: 'loans',
      fields: { loanId: 'LOANNO', itemCode: 'TOOLNO', borrowerRef: 'MEMBER', branch: 'BRANCH', issueDate: 'DATEOUT', returnDate: 'DATEIN' },
      noRecordedReturn: { blank: true, null: true, zeroDate: false },
      characterDatePolicy: variant === 'V2-O2' ? { format: options.monthFirst ? 'MM/DD/YY' : 'DD/MM/YY', centuryPivot: 50 } : undefined },
      memo: { hash: loans.memo?.sourceSha256, state: options.confirmPairing ? 'confirmed' : 'structurally-consistent',
        checked: options.confirmPairing && confirmedMemo ? { locator: confirmedMemo.locator, actor } : undefined } },
  ];
  const reportType = options.aggregate ? 'V1' : variant;
  const reportDir = reportType && ['V1', 'V2-O2', 'V4'].includes(reportType) ? 'variants/' + reportType : gold + '/report';
  const name = 'cedar-street-loans-2026-04-18.pdf';
  const report = await readReport(new File([read(reportDir + '/' + name)], name));
  try {
    const prepared = prepareComparison({ mappingConfirmed: true, scopeConfirmed: true, scope: { branch, controlDate, cutoverDate },
      control: options.noReport ? { kind: 'source-only' } : { kind: 'report', scope: report.scope, pageCount: report.pageCount,
        hash: report.sourceSha256, expectedLineIds: report.proposals.map(({ id }) => id),
        confirmed: report.proposals.map((proposal) => confirmControlLine(proposal, actor)) } }, sources);
    return createReviewBase(prepared, [catalogue, loans]);
  } finally { await report.destroy(); }
}

export const row = (key: RowDecision['key']): Citation => ({ kind: 'row', key });
export const line = (base: ReviewBase, loan: string): Citation => ({
  kind: 'line', id: base.lines.find((item) => item.kind === 'loan' && item.loanId === loan)!.id,
});
export const out = (key: RowDecision['key'], outcome: RowDecision['outcome'], item?: string): RowDecision => ({ key, outcome, item });
export async function decide(base: ReviewBase, journal: Journal, code: IssueCode, subject: string, outcomes: RowDecision[], citations: Citation[],
  options: Partial<DecisionDraft> = {}) {
  const current = await reconcile(base, journal);
  const issue = options.override ? overrideSeed(base.rowIndex.get(options.override)!) : current.issues.find((issue) => issue.code === code && issue.subject === subject)!;
  return appendDecision(base, journal, current, { actor, rationale: 'Fixture evidence reviewed.', issueKey: await issueIdentity(issue),
    outcomes, citations, nextAction: 'Shelf check T-099.', ...options }, now);
}

export async function reviewed(base: ReviewBase, options: { wrongDuplicate?: boolean; wrongAlias?: boolean; wrongDelete?: boolean; aggregate?: boolean } = {}, journal = emptyJournal()) {
  const reference = (loan: string, fallback: Citation) => options.aggregate ? fallback : line(base, loan);
  journal = await decide(base, journal, 'ITEM_ALIAS', 'L-1017', [out('loans:17', 'accept-open', options.wrongAlias ? 'T-023' : 'T-007')],
    [row('catalogue:7'), reference('L-1017', row('loans:17'))]);
  journal = await decide(base, journal, 'DUPLICATE_LOAN_ID', 'L-1018', [
    out('loans:18', options.wrongDuplicate ? 'exclude' : 'accept-open'), out('loans:19', options.wrongDuplicate ? 'accept-open' : 'exclude'),
  ], [reference('L-1018', { kind: 'memo', key: 'loans:19' })]);
  journal = await decide(base, journal, 'ORPHAN_LOAN', 'L-1020', [out('loans:20', 'hold')], [row('loans:20'), row('catalogue:32')]);
  journal = await decide(base, journal, 'DELETED_ROW', 'T-099', [out('catalogue:32', 'hold')], [row('catalogue:32'), row('loans:20')]);
  journal = await decide(base, journal, 'DELETED_ROW', 'L-1021', [out('loans:21', options.wrongDelete ? 'accept-open' : 'exclude')],
    options.wrongDelete ? [row('loans:21')] : [row('loans:21'), row('loans:5'), reference('L-1005', row('loans:5'))]);
  if (journal.policies.length) return journal;
  return appendPolicy(base, journal, await reconcile(base, journal), { actor, rationale: 'Exclude unreferenced deleted items.' }, now);
}


