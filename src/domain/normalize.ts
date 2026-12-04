import { locateMappedField, mappingProblems } from './mapping.ts';
import type { TableMapping } from './mapping.ts';
import type { AdapterResult } from '../formats/types.ts';

export function normalizeItemAlias(code: string): string {
  return code.toUpperCase().replace(/[-\s]+/gu, '').replace(/\d+/gu, (digits) => digits.replace(/^0+(?=\d)/u, ''));
}

export function normalizeCatalogue(
  source: AdapterResult, mapping: Extract<TableMapping, { role: 'catalogue' }>, schemaFingerprint: string | null,
) {
  const problems = mappingProblems(mapping, source, schemaFingerprint);
  if (problems.length) throw new Error(problems.join(' '));
  return source.rows.map((row) => ({
    ordinal: row.ordinal, deleted: row.deleted, beyondDeclaredCount: row.beyondDeclaredCount,
    itemCode: locateMappedField(source, row, mapping.fields.itemCode, mapping.codePage),
    branch: mapping.fields.branch ? locateMappedField(source, row, mapping.fields.branch, mapping.codePage) : undefined,
    displayLabel: mapping.fields.displayLabel
      ? locateMappedField(source, row, mapping.fields.displayLabel, mapping.codePage) : undefined,
  }));
}
