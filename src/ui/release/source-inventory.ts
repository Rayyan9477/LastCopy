import type { SourceInventory } from '../../persistence/case-file.ts';
import type { Setup } from '../setup/use-setup.ts';

export function sourceInventory(setup: Setup): SourceInventory | undefined {
  const { prepared, slots } = setup;
  if (!prepared || !slots.catalogue.result || !slots.loans.result) return undefined;
  const originals: SourceInventory['originals'] = [];
  for (const source of prepared.sources) {
    const slot = slots[source.role];
    const result = slot.result!;
    originals.push({ role: source.role, name: slot.table?.name ?? source.role + '.dbf', sha256: source.sha256 });
    if (source.memo?.hash && result.adapter.memo?.kind) {
      const chosen = result.memoSelection.state === 'selected' ? slot.companions[result.memoSelection.index] : undefined;
      originals.push({ role: source.role === 'catalogue' ? 'catalogue-memo' : 'loans-memo', name: chosen?.file.name ?? source.role + '.' + result.adapter.memo.kind,
        memoKind: result.adapter.memo.kind, sha256: source.memo.hash });
    }
  }
  if (prepared.control.kind === 'report') originals.push({ role: 'report', name: setup.report?.name ?? 'Control report', sha256: prepared.control.hash });
  return { originals, unreadBytes: { catalogue: slots.catalogue.result.adapter.coverage.unreadTailBytes,
    loans: slots.loans.result.adapter.coverage.unreadTailBytes } };
}

