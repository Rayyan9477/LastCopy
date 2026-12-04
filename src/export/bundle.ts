import { sha256 } from '../domain/digests.ts';
import type { ReviewRun } from '../domain/reconcile.ts';
import type { CaseDocument } from '../persistence/case-file.ts';
import { requireValue } from '../persistence/validation.ts';
import { reviewCsv } from './csv.ts';
import { encodeDecisionRecords } from './decision-records.ts';
import { jsonBytes, jsonlBytes } from './jsonl.ts';
import { outputs } from './manifest.ts';
import type { Manifest, OutputFiles } from './manifest.ts';
import { printOutputs } from './print.ts';
import { businessFingerprint, projectRecords } from './records.ts';
import type { ReleaseFiles } from './zip.ts';

export interface ReleaseArtifact { manifest: Manifest; files: ReleaseFiles; releaseId: string }

export async function makeRelease(doc: Pick<CaseDocument, 'basis' | 'journal' | 'decisionSetDigest'>, run: ReviewRun): Promise<ReleaseArtifact> {
  requireValue(doc.basis.basisDigest === run.basisDigest && doc.decisionSetDigest === run.decisionSetDigest,
    'Finish calculating the current case revision before releasing it.');
  const { basis, journal } = doc;
  const records = projectRecords(run, journal);
  const { controlDate, cutoverDate } = basis.prepared.scope;
  const manifest: Manifest = {
    schema: 'lastcopy.manifest/1', app: basis.app, rulesVersion: basis.rulesVersion, basisDigest: basis.basisDigest,
    decisionSetDigest: doc.decisionSetDigest, businessDigest: await businessFingerprint(records),
    dates: { control: controlDate, cutover: cutoverDate }, label: run.label,
    comparison: { level: run.control.level, state: run.control.state, report: run.control.reportCount,
      accepted: run.control.count, possibleRange: run.control.possible, explainedDifferences: run.control.explained },
    ledger: { loans: { ...run.loans, physical: records.loans.length, unreadBytes: basis.unreadBytes.loans },
      catalogue: { ...run.catalogue, physical: records.catalogue.length, unreadBytes: basis.unreadBytes.catalogue } },
    rollForward: controlDate !== cutoverDate || run.rollForward.closedByEvidence.length ? run.rollForward : null,
    outputs: [],
    limits: [...run.limits, ...(basis.prepared.control.kind === 'report' ? ['The control report is independent of the archive parser and reflects the legacy system’s printed view.'] : [])],
  };
  const files: OutputFiles = {
    'basis.json': jsonBytes(basis), 'catalogue.jsonl': jsonlBytes(records.catalogue), 'loans.jsonl': jsonlBytes(records.loans),
    'exceptions.jsonl': jsonlBytes(records.exceptions), 'decisions.jsonl': encodeDecisionRecords(basis, journal),
    'review.csv': reviewCsv(records), ...printOutputs(manifest, records, run, basis, journal),
  };
  manifest.outputs = await Promise.all(outputs.map(async (path) => ({ path, sha256: await sha256(files[path]), bytes: files[path].length })));
  const manifestBytes = jsonBytes(manifest);
  return { manifest, files: { ...files, 'manifest.json': manifestBytes }, releaseId: await sha256(manifestBytes) };
}
