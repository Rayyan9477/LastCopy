import type { MemoKind } from './types.ts';

export type MemoSelection =
  | { state: 'none'; candidates: number[] }
  | { state: 'ambiguous'; candidates: number[] }
  | { state: 'selected'; candidates: number[]; index: number; explicit: boolean };

export function selectMemo(
  expected: MemoKind | undefined, inputs: readonly { kind: MemoKind }[], explicitIndex?: number,
): MemoSelection {
  // Matching a kind proposes a companion. It does not attest that the file belongs to the table.
  const candidates = inputs.flatMap((source, index) => source.kind === expected ? [index] : []);
  if (explicitIndex !== undefined) {
    if (!Number.isInteger(explicitIndex) || explicitIndex < 0 || explicitIndex >= inputs.length) {
      throw new RangeError('The selected memo companion is no longer available.');
    }
    if (expected !== undefined) {
      return { state: 'selected', candidates, index: explicitIndex, explicit: true };
    }
  }
  if (candidates.length === 1) return { state: 'selected', candidates, index: candidates[0], explicit: false };
  return { state: candidates.length === 0 ? 'none' : 'ambiguous', candidates };
}
