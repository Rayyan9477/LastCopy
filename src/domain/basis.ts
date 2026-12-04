import { digest, reviewRulesVersion } from './digests.ts';
import type { PreparedCase } from './setup.ts';

export async function basisDigests(prepared: PreparedCase) {
  const { control, scope } = prepared;
  const [mappingDigest, controlLinesDigest] = await Promise.all([
    digest(prepared.sources.map(({ mapping }) => mapping)),
    digest(control.kind === 'report' ? [...control.confirmed].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0) : []),
  ]);
  const basisDigest = await digest({
    rulesVersion: reviewRulesVersion, mappingDigest, controlLinesDigest, scope,
    sources: prepared.sources.map(({ role, sha256, schemaFingerprint, memo }) => ({ role, sha256, schemaFingerprint, memo })),
    control: control.kind === 'report' ? { hash: control.hash, scope: control.scope, pageCount: control.pageCount } : null,
  });
  return { mappingDigest, controlLinesDigest, basisDigest };
}
