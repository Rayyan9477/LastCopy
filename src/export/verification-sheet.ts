import type { ReviewRun } from '../domain/reconcile.ts';
import type { Decision, DisposedRow, RowKey } from '../domain/review-types.ts';

export function verificationRows(run: ReviewRun) {
  const byKey = new Map(run.rows.map((row) => [row.key, row]));
  const catalogue = new Map<string, DisposedRow[]>();
  for (const row of run.rows) {
    if (row.role !== 'catalogue' || !row.effectiveItem) continue;
    const items = catalogue.get(row.effectiveItem) ?? [];
    items.push(row);
    catalogue.set(row.effectiveItem, items);
  }
  const holds = new Map<RowKey, Decision[]>();
  for (const issue of run.issues) {
    if (issue.state !== 'held' || !issue.decision?.nextAction) continue;
    for (const { key, outcome } of issue.decision.outcomes) {
      if (outcome !== 'hold') continue;
      const decisions = holds.get(key) ?? [];
      decisions.push(issue.decision);
      holds.set(key, decisions);
    }
  }
  return run.sample.map((key) => {
    const row = byKey.get(key)!;
    const item = row.effectiveItem;
    const matches = (item && catalogue.get(item)?.filter((entry) => entry.branch === row.branch)) || [];
    const live = matches.filter((entry) => entry.deleted === false);
    const label = row.role === 'catalogue' ? row.label
      : live.length === 1 ? live[0].label : matches.length === 1 ? matches[0].label : undefined;
    const decisions = (row.disposition === 'held' && holds.get(key)) || [];
    const actions = [...new Set(decisions.flatMap(({ nextAction }) => nextAction ? [nextAction] : []))];
    return {
      key, id: row.id ?? 'Unknown ID', item: item ?? 'Unknown item', label,
      borrower: row.role === 'loans' ? row.borrower ?? 'Unknown' : '—',
      reasons: run.sampleReasons.get(key)!.join(', '),
      action: actions.join(' / ') || (row.disposition === 'held' ? 'Investigate held row' : 'Confirm item status against source or shelf'),
      owners: decisions.map(({ actor }) => actor),
    };
  });
}
