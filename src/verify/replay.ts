import { currentBuild } from '../domain/build.ts';
import { createReviewBase } from '../domain/review-base.ts';
import { reconcile } from '../domain/reconcile.ts';
import { sha256 } from '../domain/digests.ts';
import type { Journal } from '../domain/review-types.ts';
import { businessFingerprint, projectRecords } from '../export/records.ts';
import { makeRelease } from '../export/bundle.ts';
import { outputs } from '../export/manifest.ts';
import { sameBytes } from '../export/zip.ts';
import { requireArchiveSizes } from '../formats/input-limits.ts';
import type { OriginalRole, ReleaseBasis } from '../persistence/case-basis.ts';
import { requireValue } from '../persistence/validation.ts';
import { readIntake } from '../worker/intake.ts';
import type { IntakeInput, IntakeResult } from '../worker/protocol.ts';
import type { VerifiedRelease } from './integrity.ts';
import { buildReceipt } from './receipt.ts';

type Intake = (input: IntakeInput) => Promise<IntakeResult>;
const readLocal: Intake = async (input) => (await readIntake({ ...input, type: 'read', nonce: 1 }, () => {})).result;

export async function reattachOriginals(basis: ReleaseBasis, files: Partial<Record<OriginalRole, File>>, read: Intake = readLocal) {
  const selected = basis.originals.map((original) => {
    const file = files[original.role];
    requireValue(file, 'Attach the original ' + original.name + '.');
    return { original, file };
  });
  requireArchiveSizes(selected.map(({ file }) => file));
  for (const { original, file } of selected) {
    const hash = await sha256(new Uint8Array(await file.arrayBuffer()));
    requireValue(hash === original.sha256, 'Could not reattach ' + file.name + ' (' + hash + '). Expected ' + original.name
      + ' (' + original.sha256 + ').');
  }
  const load = async (role: 'catalogue' | 'loans') => {
    const part = basis.originals.find((value) => value.role === role + '-memo');
    const table = files[role]!;
    const result = await read({ role, table, basisDigest: basis.basisDigest,
      companions: part ? [{ file: files[part.role]!, kind: part.memoKind! }] : undefined,
      selectedMemoIndex: part ? 0 : undefined });
    const source = basis.prepared.sources.find((item) => item.role === role)!;
    requireValue(result.adapter.sourceSha256 === source.sha256 && result.schemaFingerprint === source.schemaFingerprint
      && result.adapter.memo?.sourceSha256 === source.memo?.hash,
      'The original ' + role + ' schema or memo identity differs from the saved role.');
    requireValue(result.adapter.coverage.unreadTailBytes === basis.unreadBytes[role], 'The recorded coverage does not match the original ' + role + ' table.');
    return result.adapter;
  };
  const adapters = await Promise.all([load('catalogue'), load('loans')] as const);
  const base = await createReviewBase(basis.prepared, adapters);
  requireValue(base.basisDigest === basis.basisDigest, 'Reattached sources changed the review basis fingerprint.');
  return base;
}

export async function recompute(basis: ReleaseBasis, journal: Journal, files: Partial<Record<OriginalRole, File>>, read?: Intake) {
  const base = await reattachOriginals(basis, files, read);
  const run = await reconcile(base, journal);
  const records = projectRecords(run, journal);
  const businessDigest = await businessFingerprint(records);
  return { base, run, records, businessDigest };
}

export async function replayRelease(release: VerifiedRelease, files: Partial<Record<OriginalRole, File>>, read?: Intake) {
  requireValue(release.basis.app.build === currentBuild.build && release.basis.app.version === currentBuild.version,
    'Integrity passed. Replay requires build ' + release.basis.app.build + '.');
  const replay = await recompute(release.basis, release.journal, files, read);
  requireValue(replay.businessDigest === release.manifest.businessDigest && replay.run.label === release.manifest.label
    && replay.run.decisionSetDigest === release.manifest.decisionSetDigest, 'Replay differs from the recorded release.');
  const regenerated = await makeRelease({ basis: release.basis, journal: release.journal, decisionSetDigest: release.manifest.decisionSetDigest }, replay.run);
  const limits = release.manifest.limits;
  requireValue(regenerated.manifest.limits.length === limits.length && limits.every((limit, index) => limit === regenerated.manifest.limits[index]),
    'Replay differs from the recorded release: manifest.json limits.');
  for (const path of [...outputs, 'manifest.json'] as const) {
    requireValue(sameBytes(regenerated.files[path], release.files[path]), 'Replay differs from the recorded release: ' + path + '.');
  }
  return { ...replay, receipt: await buildReceipt(release, replay) };
}
