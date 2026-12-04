import { canonicalJson } from '../../domain/digests.ts';

const labels: Record<string, string> = {
  branch: 'Branch', rows: 'Source rows', evidence: 'Cited evidence', controlDate: 'Control date', cutoverDate: 'Cutover date',
  returnConvention: 'Return convention', codePage: 'Code page', datePolicies: 'Date policies', effectiveItems: 'Accepted item codes',
  reportLines: 'Printed lines', outcomes: 'Requested dispositions', aliasOpenAtCutover: 'Open at cutover', version: 'Rule version',
};

export function EvidenceDiff({ recorded, current }: { recorded: string; current?: string }) {
  if (!current) return null;
  const before = JSON.parse(recorded) as Record<string, unknown>;
  const after = JSON.parse(current) as Record<string, unknown>;
  const changes = [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => canonicalJson(before[key] ?? null) !== canonicalJson(after[key] ?? null));
  return <details className="evidence-diff">
    <summary>Inspect changed evidence</summary>
    {changes.map((key) => <section key={key}>
      <h3>{labels[key] ?? key}</h3>
      <dl>
        <div><dt>Recorded</dt><dd><pre>{JSON.stringify(before[key] ?? null, null, 2)}</pre></dd></div>
        <div><dt>Current</dt><dd><pre>{JSON.stringify(after[key] ?? null, null, 2)}</pre></dd></div>
      </dl>
    </section>)}
  </details>;
}
