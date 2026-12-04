import type { BuildIdentity } from '../domain/build.ts';
import type { ReviewRun } from '../domain/reconcile.ts';

export const outputs = ['basis.json', 'catalogue.jsonl', 'decisions.jsonl', 'exceptions.jsonl',
  'handoff.html', 'loans.jsonl', 'review.csv', 'verification-sheet.html'] as const;
export type OutputPath = typeof outputs[number];
export type ReleasePath = OutputPath | 'manifest.json';
export type OutputFiles = Record<OutputPath, Uint8Array>;

export interface Manifest {
  schema: 'lastcopy.manifest/1';
  app: BuildIdentity;
  rulesVersion: string;
  basisDigest: string;
  decisionSetDigest: string;
  businessDigest: string;
  dates: { control: string; cutover: string };
  comparison: { level: ReviewRun['control']['level']; state: ReviewRun['control']['state']; report: number | null;
    accepted: number; possibleRange: [number, number]; explainedDifferences: number };
  ledger: { loans: ReviewRun['loans'] & { physical: number; unreadBytes: number };
    catalogue: ReviewRun['catalogue'] & { physical: number; unreadBytes: number } };
  rollForward: ReviewRun['rollForward'] | null;
  label: ReviewRun['label'];
  outputs: { path: OutputPath; sha256: string; bytes: number }[];
  limits: string[];
}
