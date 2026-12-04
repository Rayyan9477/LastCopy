import { basisDigests } from '../domain/basis.ts';
import { reviewRulesVersion } from '../domain/digests.ts';
import { prepareComparison } from '../domain/setup.ts';
import { validCenturyPivot } from '../domain/mapping.ts';
import type { PreparedCase } from '../domain/setup.ts';
import type { BuildIdentity } from '../domain/build.ts';
import { validDate, validRegion } from '../evidence/control-lines.ts';
import type { Region } from '../evidence/control-lines.ts';
import type { Locator, MemoKind } from '../formats/types.ts';
import { hasFields, hasText, isEnum, isHash, isInteger, isObject, requireValue } from './validation.ts';

export const originalRoles = ['catalogue', 'catalogue-memo', 'loans', 'loans-memo', 'report'] as const;
export type OriginalRole = typeof originalRoles[number];
export interface OriginalDescriptor { role: OriginalRole; name: string; sha256: string; memoKind?: MemoKind }
export interface ReleaseBasis extends Awaited<ReturnType<typeof basisDigests>> {
  schema: 'lastcopy.basis/1';
  rulesVersion: string;
  prepared: PreparedCase;
  originals: OriginalDescriptor[];
  unreadBytes: { catalogue: number; loans: number };
  app: BuildIdentity;
}

export function validLocator(value: unknown): value is Locator {
  return isObject(value) && isHash(value.sourceSha256) && isEnum(value.role, originalRoles.slice(0, 4))
    && isObject(value.byteRange) && isInteger(value.byteRange.start)
    && isInteger(value.byteRange.length, value.role === 'catalogue-memo' || value.role === 'loans-memo' ? 0 : 1)
    && (value.recordOrdinal === undefined || isInteger(value.recordOrdinal, 1)) && (value.field === undefined || hasText(value.field));
}
export function validApp(value: unknown): value is BuildIdentity {
  return isObject(value) && hasText(value.version) && isHash(value.build);
}

function validatePrepared(value: unknown): PreparedCase {
  requireValue(isObject(value) && hasFields(value.scope, ['branch', 'controlDate', 'cutoverDate'])
    && isObject(value.control) && Array.isArray(value.sources) && value.sources.length === 2, 'Invalid review basis.');
  for (const [index, role] of ['catalogue', 'loans'].entries()) {
    const source: unknown = value.sources[index];
    requireValue(isObject(source) && source.role === role && isHash(source.sha256) && isHash(source.schemaFingerprint)
      && isObject(source.mapping) && source.mapping.role === role && source.mapping.schemaFingerprint === source.schemaFingerprint
      && hasText(source.mapping.codePage), 'Invalid ' + role + ' source mapping.');
    const mapping = source.mapping;
    requireValue(hasFields(mapping.fields, role === 'loans'
      ? ['itemCode', 'branch', 'loanId', 'borrowerRef', 'issueDate', 'returnDate'] : ['itemCode']), 'Invalid mapped columns.');
    if (role === 'loans') {
      const convention = mapping.noRecordedReturn;
      const datePolicy = mapping.characterDatePolicy;
      requireValue(isObject(convention) && ['blank', 'null', 'zeroDate'].every((key) => typeof convention[key] === 'boolean'),
        'Invalid return convention.');
      requireValue(datePolicy === undefined || (isObject(datePolicy)
        && isEnum(datePolicy.format, ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'DD/MM/YY', 'MM/DD/YY'])
        && (!['DD/MM/YY', 'MM/DD/YY'].includes(datePolicy.format) || validCenturyPivot(datePolicy.centuryPivot))),
        'Invalid character date policy.');
    } else {
      requireValue(mapping.fields.branch === undefined || hasText(mapping.fields.branch), 'Invalid catalogue branch column.');
      requireValue(mapping.fields.displayLabel === undefined || hasText(mapping.fields.displayLabel), 'Invalid catalogue display column.');
    }
    const memo = source.memo;
    if (memo !== undefined) {
      requireValue(isObject(memo) && isEnum(memo.state, ['missing', 'inconsistent', 'structurally-consistent', 'confirmed'])
        && (memo.hash === undefined ? memo.state === 'missing' : isHash(memo.hash)), 'Invalid memo descriptor.');
      if (memo.state === 'confirmed') requireValue(isObject(memo.checked) && hasText(memo.checked.actor)
        && validLocator(memo.checked.locator) && memo.checked.locator.role === role + '-memo'
        && memo.checked.locator.sourceSha256 === memo.hash, 'Invalid memo confirmation.');
      else requireValue(memo.checked === undefined, 'Unexpected memo confirmation.');
    }
  }
  const control = value.control;
  if (control.kind === 'report') {
    requireValue(isHash(control.hash) && hasFields(control.scope, ['branch', 'controlDate'])
      && isInteger(control.pageCount, 1) && control.pageCount <= 60 && Array.isArray(control.confirmed)
      && Array.isArray(control.expectedLineIds) && control.expectedLineIds.every(hasText), 'Invalid confirmed control report.');
    for (const line of control.confirmed as unknown[]) {
      requireValue(isObject(line) && hasText(line.id) && line.reportHash === control.hash && isInteger(line.page, 1)
        && isObject(line.region) && validRegion(line.region as unknown as Region) && hasText(line.confirmedBy)
        && line.independence === 'parser-independent' && isEnum(line.method, ['text-layer', 'keyed'])
        && (line.kind === 'loan' ? hasText(line.loanId) && hasText(line.item) && hasText(line.issueDate) && validDate(line.issueDate)
          : line.kind === 'total' && isInteger(line.total)), 'Invalid confirmed report line.');
    }
  } else requireValue(control.kind === 'source-only', 'Invalid report mode.');
  const prepared = value as unknown as PreparedCase;
  const valid = prepareComparison({ mappingConfirmed: true, scopeConfirmed: true, scope: prepared.scope, control: prepared.control }, prepared.sources);
  requireValue(valid.scopeComparison === prepared.scopeComparison, 'Recorded report comparison scope differs.');
  return prepared;
}

export async function readBasis(value: unknown): Promise<ReleaseBasis> {
  requireValue(isObject(value) && value.schema === 'lastcopy.basis/1' && hasText(value.rulesVersion) && validApp(value.app)
    && isHash(value.basisDigest) && isHash(value.controlLinesDigest) && isHash(value.mappingDigest)
    && isObject(value.unreadBytes) && isInteger(value.unreadBytes.catalogue) && isInteger(value.unreadBytes.loans)
    && Array.isArray(value.originals) && value.originals.length >= 2 && value.originals.length <= 5, 'Invalid basis.json header.');
  const prepared = validatePrepared(value.prepared);
  const originals = value.originals as unknown[];
  const expected: [OriginalRole, string, boolean][] = prepared.sources.flatMap(({ role, sha256, memo }) => [
    [role, sha256, false], ...(memo?.hash ? [[role + '-memo', memo.hash, true] as [OriginalRole, string, boolean]] : []),
  ]);
  if (prepared.control.kind === 'report') expected.push(['report', prepared.control.hash, false]);
  requireValue(originals.length === expected.length && expected.every(([role, hash, memo], index) => {
    const descriptor = originals[index];
    return isObject(descriptor) && descriptor.role === role && descriptor.sha256 === hash && hasText(descriptor.name)
      && (memo ? isEnum(descriptor.memoKind, ['dbt', 'fpt']) : descriptor.memoKind === undefined);
  }), 'Original file descriptors do not match the prepared case.');
  const basis = value as unknown as ReleaseBasis;
  if (basis.rulesVersion === reviewRulesVersion) {
    const digests = await basisDigests(prepared);
    for (const key of ['mappingDigest', 'controlLinesDigest', 'basisDigest'] as const)
      requireValue(digests[key] === basis[key], 'basis.json has a mismatched ' + key + '.');
  } else throw new Error('This basis rules format is unsupported by this verifier.');
  return basis;
}
