import type { TableMapping } from './mapping.ts';
import type { Locator, TableRole } from '../formats/types.ts';
import type { ControlLine, ReportScope } from '../evidence/control-lines.ts';
import { validBranch, validDate, validRegion } from '../evidence/control-lines.ts';

export interface CaseScope {
  branch: string;
  controlDate: string;
  cutoverDate: string;
}
export type ComparisonControl =
  | { kind: 'pending' }
  | { kind: 'source-only' }
  | { kind: 'report'; hash: string; scope: ReportScope | null; pageCount: number; expectedLineIds: string[]; confirmed: ControlLine[] };

export interface ComparisonSetup {
  mappingConfirmed: boolean;
  scopeConfirmed: boolean;
  scope: CaseScope;
  control: ComparisonControl;
}

export function comparisonReadiness(input: ComparisonSetup): { ready: boolean; reasons: string[]; scopeComparison: 'equal' | 'different' | 'source-only' | 'pending' } {
  const { scope, control } = input;
  const reasons: string[] = [];
  if (!input.mappingConfirmed) reasons.push('Confirm both table mappings.');
  if (!input.scopeConfirmed || !validBranch(scope.branch) || !validDate(scope.controlDate)
      || !validDate(scope.cutoverDate) || scope.controlDate > scope.cutoverDate) {
    reasons.push('Confirm the case branch, control date and cutover date.');
  }
  let scopeComparison: ReturnType<typeof comparisonReadiness>['scopeComparison'] = 'pending';
  if (control.kind === 'pending') reasons.push('Confirm a control report or choose source-only setup.');
  if (control.kind === 'source-only') scopeComparison = 'source-only';
  if (control.kind === 'report') {
    const reportScope = control.scope;
    if (!reportScope || !validBranch(reportScope.branch) || !validDate(reportScope.controlDate)) {
      reasons.push('Confirm the printed report scope.');
    } else {
      scopeComparison = reportScope.branch.trim() === scope.branch.trim() && reportScope.controlDate === scope.controlDate ? 'equal' : 'different';
    }
    const keys = new Set(control.confirmed.map((line) => line.id));
    const complete = control.expectedLineIds.length > 0 && keys.size === control.expectedLineIds.length
      && control.confirmed.length === keys.size && control.expectedLineIds.every((id) => keys.has(id))
      && control.confirmed.every((line) => line.reportHash === control.hash && !!line.confirmedBy.trim()
        && line.independence === 'parser-independent' && line.page >= 1 && line.page <= control.pageCount && validRegion(line.region));
    if (!complete) reasons.push('Confirm the control lines you are using.');
    if (control.confirmed.filter((line) => line.kind === 'total').length > 1) {
      reasons.push('Keep one total for this report scope.');
    }
  }
  return { ready: reasons.length === 0, reasons, scopeComparison };
}

export interface PreparedSource {
  role: TableRole;
  sha256: string;
  schemaFingerprint: string;
  mapping: TableMapping;
  memo?: {
    hash?: string;
    state: 'missing' | 'inconsistent' | 'structurally-consistent' | 'confirmed';
    checked?: { locator: Locator; actor: string };
  };
}

export interface PreparedCase {
  scope: CaseScope;
  sources: [PreparedSource, PreparedSource];
  control: Exclude<ComparisonControl, { kind: 'pending' }>;
  scopeComparison: 'equal' | 'different' | 'source-only';
}

export function prepareComparison(input: ComparisonSetup, sources: [PreparedSource, PreparedSource]): PreparedCase {
  const { ready, scopeComparison, reasons } = comparisonReadiness(input);
  if (!ready || scopeComparison === 'pending' || input.control.kind === 'pending') {
    throw new Error(reasons.join(' ') || 'The setup is incomplete.');
  }
  if (sources[0].role !== 'catalogue' || sources[1].role !== 'loans' || sources.some((source) =>
    source.mapping.role !== source.role || source.mapping.schemaFingerprint !== source.schemaFingerprint
  )) throw new Error('Read the current source schemas before preparing comparison.');

  const control = input.control.kind === 'report'
    ? { ...input.control, scope: { ...input.control.scope!, branch: input.control.scope!.branch.trim() } }
    : input.control;
  return structuredClone({ scope: { ...input.scope, branch: input.scope.branch.trim() }, sources, control, scopeComparison });
}
