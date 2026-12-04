import { basisDigests } from '../domain/basis.ts';
import { currentBuild } from '../domain/build.ts';
import { digest, reviewRulesVersion, sha256 } from '../domain/digests.ts';
import type { Journal, ReviewBase, RowKey } from '../domain/review-types.ts';
import type { Locator } from '../formats/types.ts';
import { jsonBytes } from '../export/jsonl.ts';
import { readBasis, validLocator } from './case-basis.ts';
import type { OriginalDescriptor, ReleaseBasis } from './case-basis.ts';
import { journalDigest, readJournal, validRowKey } from './journal.ts';
import { caseKey, hasText, isHash, isInteger, isObject, readJson, requireValue } from './validation.ts';

export const caseFileLimit = 128 * 1024 * 1024;
const maxCaseRevision = 2 ** 31 - 1;
export interface Excerpt {
  locator: Locator;
  rawHex: string;
  sha256: string;
  fields: Record<string, string | undefined>;
}
export interface CaseDocument {
  schema: 'lastcopy.case/1';
  caseId: string;
  revision: number;
  ancestors?: string[];
  updatedAt: string;
  basis: ReleaseBasis;
  decisionSetDigest: string;
  journal: Journal;
  excerpts: Excerpt[];
  caseDigest: string;
}
export type SourceInventory = Pick<ReleaseBasis, 'originals' | 'unreadBytes'>;
export interface CaseHead { revision: number; digest: string }

/** The caller selects the head for the same case ID. A legacy document can match only its own revision. */
export function continuesCase(doc: Pick<CaseDocument, 'revision' | 'caseDigest' | 'ancestors'>, head: CaseHead): boolean {
  if (doc.revision === head.revision) return doc.caseDigest === head.digest;
  if (doc.revision < head.revision || !doc.ancestors) return false;
  const firstKnownRevision = doc.revision - doc.ancestors.length;
  return head.revision >= firstKnownRevision && doc.ancestors[head.revision - firstKnownRevision] === head.digest;
}

const hexLookup = Array.from({ length: 256 }, (_, n) => n.toString(16).padStart(2, '0'));
const hexString = (bytes: Uint8Array) => Array.from(bytes, (value) => hexLookup[value]).join('');
const term = ({ locator }: Excerpt) => [locator.sourceSha256, locator.role, locator.byteRange.start, locator.byteRange.length].join('/');

function citedExcerpts(base: ReviewBase, journal: Journal, previous: Excerpt[]) {
  const excerpts = new Map(previous.map((entry) => [term(entry), entry]));
  for (const decision of journal.decisions) {
    if (decision.basisDigest !== base.basisDigest) continue;
    const dependency = JSON.parse(decision.dependencySnapshot) as { rows: ({ key: RowKey } | null)[] };
    const cites = [...decision.citations, ...dependency.rows.flatMap((row) => row ? [{ kind: 'row' as const, key: row.key }] : [])];
    for (const citation of cites) {
      if (citation.kind !== 'row' && citation.kind !== 'memo') continue;
      const row = base.rowIndex.get(citation.key);
      if (!row) continue;
      let excerpt: Excerpt;
      if (citation.kind === 'memo') {
        if (!row.memo) continue;
        excerpt = { locator: row.memo.locator, rawHex: hexString(row.memo.bytes), sha256: row.memo.digest,
          fields: { text: row.memo.text } };
      } else {
        excerpt = { locator: row.locator, rawHex: hexString(row.bytes), sha256: row.rawSha256, fields: {
          id: row.id, item: row.item, label: row.label, branch: row.branch, borrower: row.borrower,
          issueDate: row.issueDate, returnDate: row.returnDate, returnState: row.returnState,
        } };
      }
      excerpts.set(term(excerpt), excerpt);
    }
  }
  return [...excerpts.values()];
}

export async function makeCase(base: ReviewBase, journal: Journal, source: SourceInventory, caseId: string, previous?: CaseDocument): Promise<CaseDocument> {
  const basis: ReleaseBasis = { schema: 'lastcopy.basis/1', app: currentBuild, rulesVersion: reviewRulesVersion,
    prepared: base.prepared, ...await basisDigests(base.prepared), originals: source.originals, unreadBytes: source.unreadBytes };
  requireValue(basis.basisDigest === base.basisDigest, 'The prepared case changed before save.');
  const decisionSetDigest = await journalDigest(basis, journal);
  const sameEvidence = previous?.basis.basisDigest === basis.basisDigest && previous.decisionSetDigest === decisionSetDigest;
  const priorExcerpts = previous?.caseId === caseId || sameEvidence ? previous?.excerpts : undefined;
  if (previous?.caseId !== caseId) previous = undefined;
  if (previous && previous.basis.basisDigest === basis.basisDigest && previous.decisionSetDigest === decisionSetDigest
      && previous.basis.app.build === currentBuild.build && previous.basis.app.version === currentBuild.version
      && previous.basis.rulesVersion === reviewRulesVersion) return previous;
  requireValue(!previous || previous.revision < maxCaseRevision, 'The case revision limit has been reached. Open it as a separate case.');
  const fields: Omit<CaseDocument, 'caseDigest'> = {
    schema: 'lastcopy.case/1', caseId, revision: (previous?.revision ?? 0) + 1,
    ...(previous ? { ancestors: [...(previous.ancestors ?? []), previous.caseDigest] } : {}),
    updatedAt: new Date().toISOString(), basis, journal, decisionSetDigest,
    excerpts: citedExcerpts(base, journal, priorExcerpts ?? []),
  };
  return { ...fields, caseDigest: await digest(fields) };
}

export function encodeCase(value: CaseDocument) {
  const bytes = jsonBytes(value);
  requireValue(bytes.length <= caseFileLimit, 'The case file exceeds 128 MiB.');
  return bytes;
}

export async function decodeCase(bytes: Uint8Array): Promise<CaseDocument> {
  requireValue(bytes.length <= caseFileLimit, 'The case file exceeds 128 MiB.');
  const value = readJson(bytes, 'Case file');
  requireValue(isObject(value) && value.schema === 'lastcopy.case/1' && hasText(value.caseId) && caseKey.test(value.caseId)
    && isInteger(value.revision, 1) && value.revision <= maxCaseRevision && hasText(value.updatedAt) && Number.isFinite(Date.parse(value.updatedAt))
    && isHash(value.caseDigest) && isHash(value.decisionSetDigest) && Array.isArray(value.excerpts), 'Invalid Last Copy case file.');
  if (value.ancestors !== undefined) {
    requireValue(Array.isArray(value.ancestors) && value.ancestors.length > 0 && value.ancestors.length < value.revision
      && value.ancestors.every(isHash) && !value.ancestors.includes(value.caseDigest)
      && new Set(value.ancestors).size === value.ancestors.length, 'Invalid case revision history.');
  }
  const { caseDigest, ...payload } = value;
  requireValue(await digest(payload) === caseDigest, 'The case file fingerprint does not match its contents.');
  const basis = await readBasis(value.basis);
  const journal = await readJournal(value.journal);
  requireValue(await journalDigest(basis, journal) === value.decisionSetDigest, 'The case decision fingerprint does not match.');
  for (const excerpt of value.excerpts as unknown[]) {
    requireValue(isObject(excerpt) && validLocator(excerpt.locator) && typeof excerpt.rawHex === 'string'
      && excerpt.rawHex.length === excerpt.locator.byteRange.length * 2 && /^[a-f0-9]*$/u.test(excerpt.rawHex)
      && isHash(excerpt.sha256) && isObject(excerpt.fields) && Object.values(excerpt.fields).every((field) => typeof field === 'string'),
      'Invalid cited excerpt.');
    const raw = new Uint8Array(excerpt.rawHex.length / 2);
    for (let index = 0; index < raw.length; index++) raw[index] = Number.parseInt(excerpt.rawHex.slice(index * 2, index * 2 + 2), 16);
    requireValue(await sha256(raw) === excerpt.sha256, 'Cited excerpt bytes do not match their fingerprint.');
  }
  return value as unknown as CaseDocument;
}

export function roleName(source: OriginalDescriptor) {
  return { catalogue: 'Catalogue table', loans: 'Loan table', 'catalogue-memo': 'Catalogue memo',
    'loans-memo': 'Loan memo', report: 'Control report' }[source.role];
}


