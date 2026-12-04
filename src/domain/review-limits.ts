import type { CompareControlResult } from './control-comparison.ts';
import type { PreparedCase } from './setup.ts';

export const unmappedCatalogueLimit = 'No catalogue branch column was mapped; every catalogue row is treated as in scope.';

export function reviewLimits(
  prepared: PreparedCase, level: CompareControlResult['level'],
  { closures, issued, omissions }: { closures: boolean; issued: number; omissions: number },
): string[] {
  return [
    ...(closures ? ['An administrative closure was accepted from independent evidence. No return date was asserted.'] : []),
    ...(issued ? [issued + ' source-only movement(s) after the control date.'] : []),
    ...(level === 'aggregate' ? ['Control evidence covers the total only.'] : []),
    ...(level === 'source-only' ? ['A comparison requires a confirmed report for this branch and control date.'] : []),
    ...(omissions ? ['Control report omitted ' + omissions + (omissions === 1 ? ' loan' : ' loans') + '; independently confirmed.'] : []),
    ...(prepared.sources.some(({ mapping }) => mapping.role === 'catalogue' && !mapping.fields.branch) ? [unmappedCatalogueLimit] : []),
    ...(prepared.sources.some(({ memo }) => memo?.state === 'confirmed') ? ['Memo pairing confirmed by the operator.'] : []),
  ];
}
