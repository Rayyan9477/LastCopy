import { businessFingerprint } from '../export/records.ts';
import type { BusinessRecords } from '../export/records.ts';
import { jsonBytes } from '../export/jsonl.ts';
import type { OriginalRole } from '../persistence/case-basis.ts';
import { requireValue } from '../persistence/validation.ts';
import type { VerifiedRelease } from './integrity.ts';

export const receiptSchema = 'lastcopy.replay-receipt/1' as const;

export interface ReplayReceipt {
  schema: typeof receiptSchema;
  releaseId: string;
  app: { version: string; build: string };
  basisDigest: string;
  decisionSetDigest: string;
  businessDigest: string;
  originals: { role: OriginalRole; sha256: string }[];
  heldLoans: { key: string; loanId: string | null; nextAction: string | null }[];
}

export interface MatchedReplay {
  run: { decisionSetDigest: string; label: string };
  records: BusinessRecords;
  businessDigest: string;
}

const byCodeUnit = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

/** Documents one matched replay and independently binds the supplied typed records. */
export async function buildReceipt(release: VerifiedRelease, replay: MatchedReplay) {
  const { manifest, basis } = release;
  requireValue(replay.businessDigest === manifest.businessDigest && replay.run.decisionSetDigest === manifest.decisionSetDigest
    && replay.run.label === manifest.label && await businessFingerprint(replay.records) === manifest.businessDigest,
  'Replay differs from the recorded release.');
  const actions = new Map<string, string | null>();
  for (const row of replay.records.exceptions) if (row.kind === 'row' && row.disposition === 'held') actions.set(row.key, row.nextAction);
  const receipt: ReplayReceipt = {
    schema: receiptSchema,
    releaseId: release.releaseId,
    app: { version: basis.app.version, build: basis.app.build },
    basisDigest: basis.basisDigest,
    decisionSetDigest: replay.run.decisionSetDigest,
    businessDigest: replay.businessDigest,
    originals: basis.originals.map(({ role, sha256 }) => ({ role, sha256 })).sort((a, b) => byCodeUnit(a.role, b.role)),
    heldLoans: replay.records.loans.filter(({ disposition }) => disposition === 'held')
      .map(({ key, loanId }) => ({ key, loanId: loanId ?? null, nextAction: actions.get(key) ?? null }))
      .sort((a, b) => byCodeUnit(a.key, b.key)),
  };
  return { receipt, bytes: jsonBytes(receipt) };
}

export const receiptFileName = (releaseId: string) => releaseId + '.lastcopy-replay-receipt.json';
