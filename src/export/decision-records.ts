import type { Journal } from '../domain/review-types.ts';
import type { ReleaseBasis } from '../persistence/case-basis.ts';
import { readJournal } from '../persistence/journal.ts';
import { isEnum, isObject, requireValue } from '../persistence/validation.ts';
import { jsonlBytes, readJsonl } from './jsonl.ts';

import { sameBytes } from './zip.ts';

type Event = { kind: 'decision' | 'policy' | 'evidence' | 'pairing'; value: Record<string, unknown> };

export function decisionRecords(basis: ReleaseBasis, journal: Journal) {
  return [
    ...journal.decisions.map((value) => ({ kind: 'decision', value })),
    ...journal.policies.map((value) => ({ kind: 'policy', value })),
    ...journal.evidence.map((value) => ({ kind: 'evidence', value })),
    ...basis.prepared.sources.flatMap(({ role, memo }) => memo?.state === 'confirmed' ? [{ kind: 'pairing', value: { role, ...memo } }] : []),
  ];
}
const event = (value: unknown): value is Event =>
  isObject(value) && isEnum(value.kind, ['decision', 'policy', 'evidence', 'pairing']) && isObject(value.value);

export async function readDecisionRecords(basis: ReleaseBasis, bytes: Uint8Array) {
  const entries = readJsonl(bytes, event, 'decisions.jsonl');
  const journal = await readJournal({
    decisions: entries.filter(({ kind }) => kind === 'decision').map(({ value }) => value),
    evidence: entries.filter(({ kind }) => kind === 'evidence').map(({ value }) => value),
    policies: entries.filter(({ kind }) => kind === 'policy').map(({ value }) => value),
  });
  requireValue(sameBytes(bytes, encodeDecisionRecords(basis, journal)), 'decisions.jsonl differs from the canonical events or recorded pairing.');
  return journal;
}

export const encodeDecisionRecords = (basis: ReleaseBasis, journal: Journal) => jsonlBytes(decisionRecords(basis, journal));
